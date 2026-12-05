import { BadRequestException, Injectable, ServiceUnavailableException } from '@nestjs/common';
import { ListingStatus, Prisma, TaxiDriverStatus } from '@prisma/client';

import { PUBLIC_TAXI_STATUSES } from '../taxi-drivers/taxi-visibility';

import type { AuthenticatedUser } from '../auth/types/authenticated-request.interface';
import { prisma } from '../database/prisma';
import { SearchSort, SearchType, type SearchQueryDto } from './dto/search-query.dto';
import { kigaliDayEndExclusive, kigaliDayStart } from '../common/calendar-date';
import { resolveCarHostDisplay } from '../common/listing-host.util';
import { coordsForRwandaCity, distanceMeters } from './rwanda-city-coords';
import {
  canonicalRwandaCity,
  citySearchNeedles,
  sqlCarListingInCity,
  sqlDriverServesCity,
  sqlTransmissionMatches,
} from './rwanda-location.util';
import {
  sqlCarIsAvailableNow,
  sqlCarIsFreeForTripWindow,
  sqlDriverIsAvailableNow,
  sqlDriverIsFreeForTripWindow,
} from './search-occupancy.util';

function rethrowSchemaDrift(error: unknown): never {
  const message = error instanceof Error ? error.message.toLowerCase() : String(error).toLowerCase();
  if (
    message.includes('does not exist') ||
    message.includes('invalid input value for enum') ||
    message.includes('undefined_column') ||
    message.includes('undefined_table') ||
    (error instanceof Prisma.PrismaClientKnownRequestError &&
      (error.code === 'P2010' || error.code === 'P2021' || error.code === 'P2022'))
  ) {
    throw new ServiceUnavailableException(
      'Database schema is outdated. Apply pending Prisma migrations on the production database, then redeploy the API.',
    );
  }
  throw error;
}

interface SearchCarRow {
  id: string;
  ownerId: string;
  title: string;
  description: string | null;
  vehicleType: string;
  serviceType: string;
  brand: string;
  model: string;
  year: number;
  seats: number;
  transmission: string | null;
  fuelType: string | null;
  color: string | null;
  dailyRateInCityRwf: number;
  dailyRateOutsideCityRwf: number;
  listingCity: string;
  locationText: string;
  photos: string[];
  features: string[];
  status: ListingStatus;
  createdAt: Date;
  updatedAt: Date;
  distanceMeters: number | null;
  pickupLatitude: number | null;
  pickupLongitude: number | null;
  searchRank: number;
  isBookedNow: boolean;
  verified: boolean;
  ownerFullName: string | null;
  ownerHostType: string | null;
  ownerCompanyName: string | null;
}

interface SearchDriverRow {
  id: string;
  userId: string;
  fullName: string;
  profilePhotoUrl: string | null;
  status: string;
  driverCategory: string;
  yearsExperience: number;
  biography: string | null;
  primaryCity: string;
  languages: string[];
  categories: string[];
  vehicleTypes: string[];
  certifications: string[];
  serviceAreas: string[];
  availabilityCalendar: Prisma.JsonValue;
  rating: number | null;
  completedTrips: number;
  dailyRateRwf: number;
  hourlyRateRwf: number | null;
  weeklyRateRwf: number | null;
  monthlyRateRwf: number | null;
  createdAt: Date;
  updatedAt: Date;
  distanceMeters: number | null;
  primaryCityLatitude: number | null;
  primaryCityLongitude: number | null;
  searchRank: number;
  isBookedNow: boolean;
  adminVerifiedAt: Date | null;
}

@Injectable()
export class SearchService {
  async search(query: SearchQueryDto, user?: AuthenticatedUser) {
    const type = query.type ?? SearchType.all;
    const coordinates = await this.resolveCoordinates(query.latitude, query.longitude, query.location);
    this.validateCoordinates(coordinates.latitude, coordinates.longitude);
    this.validateDateRange(query.from, query.to);
    this.validateSeats(query.seatsMin, query.seatsMax);
    this.validatePrice(query.priceMin, query.priceMax);
    const includeExactRates = Boolean(user);
    const shouldSearchCars = type === SearchType.all || type === SearchType.cars;
    const shouldSearchDrivers = type === SearchType.all || type === SearchType.drivers;
    const shouldSearchTaxis = type === SearchType.all || type === SearchType.taxis;
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;

    try {
      const [cars, drivers, taxis] = await Promise.all([
        shouldSearchCars ? this.searchCars(query, coordinates, includeExactRates) : Promise.resolve([]),
        shouldSearchDrivers
          ? this.searchDrivers(query, coordinates, includeExactRates)
          : Promise.resolve([]),
        shouldSearchTaxis ? this.searchTaxis(query, coordinates) : Promise.resolve([]),
      ]);

      return {
        type,
        cars,
        drivers,
        taxis,
        pagination: {
          limit,
          offset,
          hasMoreCars: shouldSearchCars ? cars.length === limit : false,
          hasMoreDrivers: shouldSearchDrivers ? drivers.length === limit : false,
          hasMoreTaxis: shouldSearchTaxis ? taxis.length === limit : false,
        },
      };
    } catch (error) {
      rethrowSchemaDrift(error);
    }
  }

  private async searchCars(
    query: SearchQueryDto,
    coordinates: { latitude?: number; longitude?: number },
    includeExactRates: boolean,
  ) {
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;
    const conditions: Prisma.Sql[] = [
      Prisma.sql`cl.status IN ('active'::"ListingStatus", 'booked'::"ListingStatus")`,
    ];
    const searchVector = Prisma.sql`
      to_tsvector(
        'simple',
        concat_ws(' ', cl.brand, cl.model, cl.title, coalesce(cl.description, ''))
      )
    `;
    const hasQuery = Boolean(query.query?.trim());
    const tripWindow = this.dateWindow(query.from, query.to);

    if (hasQuery) {
      conditions.push(Prisma.sql`${searchVector} @@ plainto_tsquery('simple', ${query.query!.trim()})`);
    }

    const canonicalCity = canonicalRwandaCity(query.location);
    const hasGeo = coordinates.latitude !== undefined && coordinates.longitude !== undefined;
    if (hasGeo) {
      const radiusMeters = Math.round((query.radiusKm ?? 25) * 1000);
      if (canonicalCity) {
        conditions.push(Prisma.sql`(
          (
            cl.pickup_location IS NOT NULL
            AND ST_DWithin(
              cl.pickup_location,
              ST_SetSRID(ST_MakePoint(${coordinates.longitude!}, ${coordinates.latitude!}), 4326)::geography,
              ${radiusMeters}
            )
          )
          OR ${sqlCarListingInCity(canonicalCity)}
        )`);
      } else {
        conditions.push(Prisma.sql`
          cl.pickup_location IS NOT NULL
          AND ST_DWithin(
            cl.pickup_location,
            ST_SetSRID(ST_MakePoint(${coordinates.longitude!}, ${coordinates.latitude!}), 4326)::geography,
            ${radiusMeters}
          )
        `);
      }
    } else if (canonicalCity) {
      conditions.push(sqlCarListingInCity(canonicalCity));
    }

    if (query.vehicleType) {
      conditions.push(Prisma.sql`cl.vehicle_type = ${query.vehicleType}::"VehicleType"`);
    }
    if (query.serviceType) {
      conditions.push(Prisma.sql`cl.service_type = ${query.serviceType}::"ServiceType"`);
    }
    if (query.seatsMin !== undefined) {
      conditions.push(Prisma.sql`cl.seats >= ${query.seatsMin}`);
    }
    if (query.seatsMax !== undefined) {
      conditions.push(Prisma.sql`cl.seats <= ${query.seatsMax}`);
    }
    if (query.transmission) {
      conditions.push(sqlTransmissionMatches(Prisma.sql`cl.transmission`, query.transmission));
    }
    if (query.fuelType) {
      conditions.push(Prisma.sql`lower(coalesce(cl.fuel_type, '')) = lower(${query.fuelType})`);
    }
    if (query.brand) {
      conditions.push(Prisma.sql`lower(cl.brand) = lower(${query.brand})`);
    }
    if (query.model) {
      conditions.push(Prisma.sql`lower(cl.model) = lower(${query.model})`);
    }
    if (query.priceMin !== undefined) {
      conditions.push(Prisma.sql`cl.daily_rate_in_city_rwf >= ${query.priceMin}`);
    }
    if (query.priceMax !== undefined) {
      conditions.push(Prisma.sql`cl.daily_rate_in_city_rwf <= ${query.priceMax}`);
    }
    if (query.yearMin !== undefined) {
      conditions.push(Prisma.sql`cl.year >= ${query.yearMin}`);
    }

    if (query.availableNow) {
      conditions.push(sqlCarIsAvailableNow());
    }

    if (tripWindow) {
      conditions.push(Prisma.sql`cl.status != 'booked'::"ListingStatus"`);
      conditions.push(sqlCarIsFreeForTripWindow(tripWindow.start, tripWindow.endExclusive));
    }

    const whereClause = Prisma.join(conditions, ' AND ');
    const rows = await prisma.$queryRaw<SearchCarRow[]>(Prisma.sql`
      SELECT
        cl.id,
        cl.owner_id AS "ownerId",
        cl.title,
        cl.description,
        cl.vehicle_type AS "vehicleType",
        cl.service_type AS "serviceType",
        cl.brand,
        cl.model,
        cl.year,
        cl.seats,
        cl.transmission,
        cl.fuel_type AS "fuelType",
        cl.color AS "color",
        cl.daily_rate_in_city_rwf AS "dailyRateInCityRwf",
        cl.daily_rate_outside_city_rwf AS "dailyRateOutsideCityRwf",
        cl.listing_city AS "listingCity",
        cl.location_text AS "locationText",
        cl.photos,
        cl.features,
        cl.status,
        cl.created_at AS "createdAt",
        cl.updated_at AS "updatedAt",
        ${
          hasGeo
            ? Prisma.sql`ST_Distance(
                cl.pickup_location,
                ST_SetSRID(ST_MakePoint(${coordinates.longitude!}, ${coordinates.latitude!}), 4326)::geography
              )`
            : Prisma.sql`NULL`
        } AS "distanceMeters",
        ST_Y(cl.pickup_location::geometry) AS "pickupLatitude",
        ST_X(cl.pickup_location::geometry) AS "pickupLongitude",
        ${
          hasQuery
            ? Prisma.sql`ts_rank_cd(${searchVector}, plainto_tsquery('simple', ${query.query!.trim()}))`
            : Prisma.sql`0`
        } AS "searchRank",
        (SELECT u.full_name FROM users u WHERE u.id = cl.owner_id) AS "ownerFullName",
        cop.host_type::text AS "ownerHostType",
        cop.company_name AS "ownerCompanyName",
        (
          cl.status = 'booked'::"ListingStatus"
          OR EXISTS (
            SELECT 1 FROM car_bookings cb_now
            WHERE cb_now.listing_id = cl.id
              AND cb_now.status IN ('confirmed', 'active', 'disputed')
              AND cb_now.end_date > NOW()
          )
          ${
            tripWindow
              ? Prisma.sql`OR EXISTS (
                  SELECT 1 FROM car_bookings cb_range
                  WHERE cb_range.listing_id = cl.id
                    AND cb_range.status IN ('confirmed', 'active', 'disputed')
                    AND cb_range.start_date < ${tripWindow.endExclusive}
                    AND cb_range.end_date > ${tripWindow.start}
                )`
              : Prisma.empty
          }
        ) AS "isBookedNow",
        (cop.verified_at IS NOT NULL) AS "verified"
      FROM car_listings cl
      LEFT JOIN car_owner_profiles cop ON cop.user_id = cl.owner_id
      WHERE ${whereClause}
      ORDER BY
        ${
          this.isPriceSort(query.sort)
            ? this.orderByPriceOrFallback(
                query.sort,
                Prisma.sql`cl.daily_rate_in_city_rwf`,
                Prisma.empty,
              )
            : this.companyHostPriorityOrder()
        }
        ${
          this.isPriceSort(query.sort)
            ? this.companyHostPriorityOrder()
            : Prisma.empty
        }
        ${hasQuery ? Prisma.sql`"searchRank" DESC,` : Prisma.empty}
        ${hasGeo ? Prisma.sql`"distanceMeters" ASC,` : Prisma.empty}
        cl.created_at DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `);

    return rows.map((row) => {
      const host = resolveCarHostDisplay({
        hostType: row.ownerHostType,
        companyName: row.ownerCompanyName,
        ownerFullName: row.ownerFullName ?? 'Host',
      });
      return {
      id: row.id,
      ownerId: row.ownerId,
      title: row.title,
      description: row.description,
      vehicleType: row.vehicleType,
      serviceType: row.serviceType,
      brand: row.brand,
      model: row.model,
      year: row.year,
      seats: row.seats,
      transmission: row.transmission,
      fuelType: row.fuelType,
      color: row.color,
      locationText: row.locationText,
      photos: row.photos,
      features: row.features,
      status: row.status,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      distanceMeters: row.distanceMeters,
      pickupLatitude: row.pickupLatitude,
      pickupLongitude: row.pickupLongitude,
      isBookedNow: Boolean(row.isBookedNow),
      verified: Boolean(row.verified),
      dailyRateInCityRwf: row.dailyRateInCityRwf,
      ...(includeExactRates
        ? { dailyRateOutsideCityRwf: row.dailyRateOutsideCityRwf }
        : {}),
      listingCity: row.listingCity,
      hostDisplayName: host.hostDisplayName,
      isCompanyHost: host.isCompanyHost,
      companyName: host.companyName,
    };
    });
  }

  private async searchDrivers(
    query: SearchQueryDto,
    coordinates: { latitude?: number; longitude?: number },
    includeExactRates: boolean,
  ) {
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;
    const conditions: Prisma.Sql[] = [];
    const searchVector = Prisma.sql`
      to_tsvector(
        'simple',
        concat_ws(
          ' ',
          coalesce(u.full_name, ''),
          coalesce(dp.biography, ''),
          array_to_string(dp.categories, ' '),
          array_to_string(dp.service_areas, ' '),
          array_to_string(dp.certifications, ' ')
        )
      )
    `;
    const hasQuery = Boolean(query.query?.trim());
    if (hasQuery) {
      conditions.push(Prisma.sql`${searchVector} @@ plainto_tsquery('simple', ${query.query!.trim()})`);
    }

    const canonicalCity = canonicalRwandaCity(query.location);
    const hasGeo = coordinates.latitude !== undefined && coordinates.longitude !== undefined;
    if (hasGeo) {
      const radiusMeters = Math.round((query.radiusKm ?? 25) * 1000);
      if (canonicalCity) {
        conditions.push(Prisma.sql`(
          (
            dp.primary_city_location IS NOT NULL
            AND ST_DWithin(
              dp.primary_city_location,
              ST_SetSRID(ST_MakePoint(${coordinates.longitude!}, ${coordinates.latitude!}), 4326)::geography,
              ${radiusMeters}
            )
          )
          OR ${sqlDriverServesCity(canonicalCity)}
        )`);
      } else {
        conditions.push(Prisma.sql`
          dp.primary_city_location IS NOT NULL
          AND ST_DWithin(
            dp.primary_city_location,
            ST_SetSRID(ST_MakePoint(${coordinates.longitude!}, ${coordinates.latitude!}), 4326)::geography,
            ${radiusMeters}
          )
        `);
      }
    } else if (canonicalCity) {
      conditions.push(sqlDriverServesCity(canonicalCity));
    }

    if (query.driverCategory) {
      conditions.push(Prisma.sql`(
        dp.driver_category = ${query.driverCategory}::"DriverCategory"
        OR ${query.driverCategory}::"DriverCategory" = ANY(dp.categories)
      )`);
    }

    if (query.driverHasVehicle === true) {
      conditions.push(Prisma.sql`array_length(dp.vehicle_types, 1) > 0`);
    } else if (query.driverHasVehicle === false) {
      conditions.push(Prisma.sql`(dp.vehicle_types IS NULL OR array_length(dp.vehicle_types, 1) IS NULL OR array_length(dp.vehicle_types, 1) = 0)`);
    }

    if (query.driverTransmission) {
      conditions.push(sqlTransmissionMatches(Prisma.sql`dp.transmission`, query.driverTransmission));
    }

    if (query.driverLicenseCategory) {
      const certValue = `License: ${query.driverLicenseCategory}`;
      conditions.push(Prisma.sql`${certValue} = ANY(dp.certifications)`);
    }
    if (query.priceMin !== undefined) {
      conditions.push(Prisma.sql`dp.daily_rate_rwf >= ${query.priceMin}`);
    }
    if (query.priceMax !== undefined) {
      conditions.push(Prisma.sql`dp.daily_rate_rwf <= ${query.priceMax}`);
    }
    if (query.experienceMin !== undefined) {
      conditions.push(Prisma.sql`dp.years_experience >= ${query.experienceMin}`);
    }

    conditions.push(Prisma.sql`dp.status = 'approved'::"DriverProfileStatus"`);
    conditions.push(
      Prisma.sql`dp.marketplace_visibility IN ('active'::"MarketplaceVisibility", 'booked'::"MarketplaceVisibility")`,
    );

    const tripWindow = this.dateWindow(query.from, query.to);

    if (query.availableNow) {
      conditions.push(sqlDriverIsAvailableNow());
    }

    if (tripWindow) {
      conditions.push(Prisma.sql`dp.marketplace_visibility != 'booked'::"MarketplaceVisibility"`);
      conditions.push(sqlDriverIsFreeForTripWindow(tripWindow.start, tripWindow.endExclusive));
    }

    const whereClause = conditions.length > 0 ? Prisma.join(conditions, ' AND ') : Prisma.sql`TRUE`;
    const rows = await prisma.$queryRaw<SearchDriverRow[]>(Prisma.sql`
      SELECT
        dp.id,
        dp.user_id AS "userId",
        u.full_name AS "fullName",
        u.avatar_url AS "profilePhotoUrl",
        dp.status::text AS status,
        dp.admin_verified_at AS "adminVerifiedAt",
        dp.driver_category AS "driverCategory",
        dp.years_experience AS "yearsExperience",
        dp.biography,
        dp.primary_city AS "primaryCity",
        dp.languages,
        dp.categories,
        dp.vehicle_types AS "vehicleTypes",
        dp.certifications,
        dp.service_areas AS "serviceAreas",
        dp.availability_calendar AS "availabilityCalendar",
        dp.rating::float8 AS rating,
        dp.completed_trips AS "completedTrips",
        dp.daily_rate_rwf::float8 AS "dailyRateRwf",
        dp.hourly_rate_rwf::float8 AS "hourlyRateRwf",
        dp.weekly_rate_rwf::float8 AS "weeklyRateRwf",
        dp.monthly_rate_rwf::float8 AS "monthlyRateRwf",
        dp.created_at AS "createdAt",
        dp.updated_at AS "updatedAt",
        ${
          hasGeo
            ? Prisma.sql`ST_Distance(
                dp.primary_city_location,
                ST_SetSRID(ST_MakePoint(${coordinates.longitude!}, ${coordinates.latitude!}), 4326)::geography
              )`
            : Prisma.sql`NULL`
        } AS "distanceMeters",
        ST_Y(dp.primary_city_location::geometry) AS "primaryCityLatitude",
        ST_X(dp.primary_city_location::geometry) AS "primaryCityLongitude",
        ${
          hasQuery
            ? Prisma.sql`ts_rank_cd(${searchVector}, plainto_tsquery('simple', ${query.query!.trim()}))`
            : Prisma.sql`0`
        } AS "searchRank",
        (
          dp.marketplace_visibility = 'booked'::"MarketplaceVisibility"
          OR EXISTS (
            SELECT 1 FROM driver_bookings db_now
            WHERE db_now.driver_id = dp.user_id
              AND db_now.status IN ('confirmed', 'active', 'disputed')
              AND db_now.end_at > NOW()
          )
          ${
            tripWindow
              ? Prisma.sql`OR EXISTS (
                  SELECT 1 FROM driver_bookings db_range
                  WHERE db_range.driver_id = dp.user_id
                    AND db_range.status IN ('confirmed', 'active', 'disputed')
                    AND db_range.start_at < ${tripWindow.endExclusive}
                    AND db_range.end_at > ${tripWindow.start}
                )`
              : Prisma.empty
          }
        ) AS "isBookedNow"
      FROM driver_profiles dp
      INNER JOIN users u ON u.id = dp.user_id
      WHERE ${whereClause}
      ORDER BY
        ${this.orderByPriceOrFallback(
          query.sort,
          Prisma.sql`dp.daily_rate_rwf`,
          query.sort === SearchSort.rating
            ? Prisma.sql`dp.rating DESC NULLS LAST,`
            : Prisma.empty,
        )}
        ${hasQuery ? Prisma.sql`"searchRank" DESC,` : Prisma.empty}
        ${hasGeo ? Prisma.sql`"distanceMeters" ASC,` : Prisma.empty}
        dp.created_at DESC
      LIMIT ${limit}
      OFFSET ${offset}
    `);

    return rows.map((row) => ({
      id: row.id,
      userId: row.userId,
      fullName: row.fullName,
      profilePhotoUrl: row.profilePhotoUrl,
      status: row.status,
      verified: row.adminVerifiedAt != null,
      driverCategory: row.driverCategory,
      yearsExperience: row.yearsExperience,
      biography: row.biography,
      primaryCity: row.primaryCity,
      languages: row.languages,
      categories: row.categories,
      vehicleTypes: row.vehicleTypes,
      certifications: row.certifications,
      serviceAreas: row.serviceAreas,
      availabilityCalendar: row.availabilityCalendar,
      rating: row.rating,
      completedTrips: row.completedTrips,
      createdAt: row.createdAt,
      updatedAt: row.updatedAt,
      distanceMeters: row.distanceMeters,
      primaryCityLatitude: row.primaryCityLatitude,
      primaryCityLongitude: row.primaryCityLongitude,
      isBookedNow: Boolean(row.isBookedNow),
      dailyRateRwf: row.dailyRateRwf,
      ...(includeExactRates
        ? {
            hourlyRateRwf: row.hourlyRateRwf,
            weeklyRateRwf: row.weeklyRateRwf,
            monthlyRateRwf: row.monthlyRateRwf,
          }
        : {}),
    }));
  }

  private async searchTaxis(
    query: SearchQueryDto,
    coordinates: { latitude?: number; longitude?: number },
  ) {
    const limit = query.limit ?? 20;
    const offset = query.offset ?? 0;
    const needle = query.query?.trim().toLowerCase();
    const locationNeedle = query.location?.trim().toLowerCase();
    const canonicalCity = canonicalRwandaCity(query.location);
    const cityNeedles = canonicalCity ? citySearchNeedles(canonicalCity) : locationNeedle ? [locationNeedle] : [];
    const hasGeo = coordinates.latitude !== undefined && coordinates.longitude !== undefined;
    const radiusMeters = Math.round((query.radiusKm ?? 25) * 1000);

    const rows = await prisma.taxiDriver.findMany({
      where: {
        status: { in: PUBLIC_TAXI_STATUSES },
      },
      orderBy: { createdAt: 'desc' },
      select: {
        id: true,
        fullName: true,
        phone: true,
        city: true,
        seats: true,
        details: true,
        carModel: true,
        vehicleType: true,
        features: true,
        languages: true,
        workLocationText: true,
        contactPhoneEnabled: true,
        contactWhatsappEnabled: true,
        whatsapp: true,
        photos: true,
        photoUrl: true,
        profilePhotoUrl: true,
        status: true,
      },
    });

    const mapped = rows
      .map((row) => {
        const coords = coordsForRwandaCity(row.city);
        const distance =
          hasGeo && coords
            ? distanceMeters(
                { latitude: coordinates.latitude!, longitude: coordinates.longitude! },
                coords,
              )
            : null;
        return {
          ...row,
          distanceMeters: distance,
          cityLatitude: coords?.latitude ?? null,
          cityLongitude: coords?.longitude ?? null,
        };
      })
      .filter((row) => {
        if (query.availableNow && row.status === TaxiDriverStatus.booked) return false;
        if (needle) {
          const haystack = [row.fullName, row.city, row.carModel, row.vehicleType, row.details]
            .filter(Boolean)
            .join(' ')
            .toLowerCase();
          if (!haystack.includes(needle)) return false;
        }
        if (cityNeedles.length > 0) {
          const hay = [row.city, row.workLocationText].filter(Boolean).join(' ').toLowerCase();
          const cityMatch = cityNeedles.some((part) => hay.includes(part));
          if (!cityMatch && !hasGeo) return false;
          if (hasGeo) {
            if (cityMatch) return true;
            if (row.distanceMeters == null) return false;
            return row.distanceMeters <= radiusMeters;
          }
        }
        if (hasGeo) {
          if (row.distanceMeters == null) return false;
          return row.distanceMeters <= radiusMeters;
        }
        return true;
      })
      .sort((a, b) => {
        if (a.distanceMeters != null && b.distanceMeters != null) {
          return a.distanceMeters - b.distanceMeters;
        }
        return 0;
      });

    return mapped.slice(offset, offset + limit);
  }

  private validateCoordinates(latitude?: number, longitude?: number) {
    const hasLat = latitude !== undefined;
    const hasLng = longitude !== undefined;
    if (hasLat !== hasLng) {
      throw new BadRequestException('latitude and longitude must be provided together.');
    }
  }

  private async resolveCoordinates(latitude?: number, longitude?: number, location?: string) {
    if (latitude !== undefined || longitude !== undefined) {
      return { latitude, longitude };
    }

    if (!location) {
      return { latitude: undefined, longitude: undefined };
    }

    const directCoordinates = this.parseCoordinatesFromLocation(location);
    if (directCoordinates) {
      return directCoordinates;
    }

    const canonical = canonicalRwandaCity(location);
    const cityCoords = coordsForRwandaCity(canonical ?? location);
    if (cityCoords) {
      return cityCoords;
    }

    return this.geocodeLocation(location);
  }

  private parseCoordinatesFromLocation(location: string): { latitude: number; longitude: number } | null {
    const [latRaw, lngRaw, ...rest] = location.split(',');
    if (!latRaw || !lngRaw || rest.length > 0) {
      return null;
    }

    const parsedLat = Number(latRaw.trim());
    const parsedLng = Number(lngRaw.trim());
    if (!Number.isFinite(parsedLat) || !Number.isFinite(parsedLng)) {
      return null;
    }

    return {
      latitude: parsedLat,
      longitude: parsedLng,
    };
  }

  private async geocodeLocation(location: string): Promise<{ latitude: number; longitude: number }> {
    const { geocode } = await import('../geocoding/nominatim.service');
    const result = await geocode(location);
    return { latitude: result.latitude, longitude: result.longitude };
  }

  /** A single date searches that Kigali calendar day. Both dates are inclusive. */
  private dateWindow(from?: string, to?: string): { start: Date; endExclusive: Date } | null {
    if (!from && !to) return null;
    const startValue = from || to!;
    const endValue = to || from!;
    let start: Date;
    let endExclusive: Date;
    try {
      start = kigaliDayStart(startValue);
      endExclusive = kigaliDayEndExclusive(endValue);
    } catch {
      throw new BadRequestException('Enter a valid date range.');
    }
    if (start >= endExclusive) {
      throw new BadRequestException('Return date must be on or after the pick-up date.');
    }
    return { start, endExclusive };
  }

  private validateDateRange(from?: string, to?: string) {
    this.dateWindow(from, to);
  }

  private validateSeats(seatsMin?: number, seatsMax?: number) {
    if (seatsMin !== undefined && seatsMax !== undefined && seatsMin > seatsMax) {
      throw new BadRequestException('seatsMin cannot be greater than seatsMax.');
    }
  }

  private validatePrice(priceMin?: number, priceMax?: number) {
    if (priceMin !== undefined && priceMax !== undefined && priceMin > priceMax) {
      throw new BadRequestException('priceMin cannot be greater than priceMax.');
    }
  }

  private orderByPriceOrFallback(sort: SearchSort | undefined, priceColumn: Prisma.Sql, fallback: Prisma.Sql) {
    if (sort === SearchSort.price_asc) return Prisma.sql`${priceColumn} ASC,`;
    if (sort === SearchSort.price_desc) return Prisma.sql`${priceColumn} DESC,`;
    return fallback;
  }

  private isPriceSort(sort?: SearchSort): boolean {
    return sort === SearchSort.price_asc || sort === SearchSort.price_desc;
  }

  /** Fleet partners (host_type company) rank above individual hosts in filtered car search. */
  private companyHostPriorityOrder(): Prisma.Sql {
    return Prisma.sql`CASE WHEN cop.host_type = 'company'::"CarHostType" THEN 0 ELSE 1 END,`;
  }
}
