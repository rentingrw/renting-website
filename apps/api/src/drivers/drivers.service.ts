import {
  BadRequestException,
  ForbiddenException,
  Injectable,
  NotFoundException,
  UnauthorizedException,
} from '@nestjs/common';
import {
  BookingStatus,
  DriverProfileStatus,
  MarketplaceVisibility,
  Prisma,
  type User,
} from '@prisma/client';

import type { AuthenticatedUser } from '../auth/types/authenticated-request.interface';
import type { ProviderAgreementDto } from '../common/dto/provider-agreement.dto';
import { assertAndRecordProviderAgreement } from '../common/provider-agreement.util';
import { prisma } from '../database/prisma';
import { NotificationsService } from '../notifications/notifications.service';
import { driverIsBookedNow } from '../bookings/booking-desk.util';
import { syncDriverBookedStatus } from '../bookings/booking-occupancy.util';
import type { MarketplaceVisibilityStatus } from '../common/dto/marketplace-visibility.dto';
import { assertDriverProfileReadyForReview } from './driver-enrollment.validation';
import { CreateDriverProfileDto, UpdateDriverProfileDto } from './dto/upsert-driver-profile.dto';

type DriverProfileWithUser = Prisma.DriverProfileGetPayload<{
  include: {
    user: {
      select: {
        id: true;
        fullName: true;
        avatarUrl: true;
        trustScore: true;
        phone: true;
      };
    };
  };
}>;

const COMPLETED_DRIVER_BOOKING_STATUSES = new Set<BookingStatus>([
  BookingStatus.completed,
  BookingStatus.auto_completed,
  BookingStatus.disputed,
]);

@Injectable()
export class DriversService {
  constructor(private readonly notificationsService: NotificationsService) {}

  async createProfile(authUser: AuthenticatedUser, payload: CreateDriverProfileDto) {
    const user = await this.requireDriver(authUser.clerkUserId);
    this.validateAvailabilityCalendar(payload.availabilityCalendar);

    const existing = await prisma.driverProfile.findUnique({
      where: { userId: user.id },
      select: { id: true },
    });

    if (existing) {
      throw new BadRequestException('Driver profile already exists. Use PATCH /drivers/profile to update it.');
    }

    const coordinates = await this.geocodePrimaryCity(payload.primaryCity);

    const created = await prisma.$transaction(async (tx) => {
      const profile = await tx.driverProfile.create({
        data: {
          userId: user.id,
          driverCategory: payload.driverCategory,
          yearsExperience: payload.yearsExperience,
          biography: payload.biography,
          dailyRateRwf: new Prisma.Decimal(payload.dailyRateRwf),
          hourlyRateRwf:
            payload.hourlyRateRwf === undefined ? undefined : new Prisma.Decimal(payload.hourlyRateRwf),
          weeklyRateRwf:
            payload.weeklyRateRwf === undefined ? undefined : new Prisma.Decimal(payload.weeklyRateRwf),
          monthlyRateRwf:
            payload.monthlyRateRwf === undefined ? undefined : new Prisma.Decimal(payload.monthlyRateRwf),
          primaryCity: payload.primaryCity.trim(),
          languages: payload.languages,
          categories: payload.categories,
          vehicleTypes: payload.vehicleTypes,
          certifications: payload.certifications,
          serviceAreas: payload.serviceAreas,
          licenseCategories: payload.licenseCategories ?? [],
          transmission: payload.transmission,
          addressText: payload.addressText ?? payload.primaryCity.trim(),
          idDocumentUrl: payload.idDocumentUrl,
          licenseDocumentUrl: payload.licenseDocumentUrl,
          availabilityCalendar: payload.availabilityCalendar as unknown as Prisma.JsonArray,
        },
      });

      await this.setPrimaryCityLocation(profile.id, coordinates.latitude, coordinates.longitude, tx);

      if (payload.phone || payload.profilePhotoUrl) {
        await tx.user.update({
          where: { id: user.id },
          data: {
            ...(payload.phone ? { phone: payload.phone } : {}),
            ...(payload.profilePhotoUrl ? { avatarUrl: payload.profilePhotoUrl } : {}),
          },
        });
      }

      return tx.driverProfile.findUnique({
        where: { id: profile.id },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
              trustScore: true,
              phone: true,
            },
          },
        },
      });
    });

    if (!created) {
      throw new NotFoundException('Failed to create driver profile.');
    }

    this.notificationsService.queueAdminContactAlert({
      subject: 'New driver on renting.rw',
      intro: 'Someone applied to drive. Reach them for any missing information.',
      rows: [
        { label: 'Name', value: user.fullName },
        { label: 'Phone', value: payload.phone || user.phone },
        { label: 'WhatsApp', value: user.whatsapp },
        { label: 'Email', value: user.email },
        { label: 'City', value: payload.primaryCity },
      ],
    });

    return this.mapProfile(created, true);
  }

  async updateProfile(authUser: AuthenticatedUser, payload: UpdateDriverProfileDto) {
    const user = await this.requireDriver(authUser.clerkUserId);
    const profile = await prisma.driverProfile.findUnique({
      where: { userId: user.id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            trustScore: true,
            phone: true,
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Driver profile not found. Create one first.');
    }

    if (payload.availabilityCalendar) {
      this.validateAvailabilityCalendar(payload.availabilityCalendar);
    }

    const updateData: Prisma.DriverProfileUpdateInput = {};
    if (payload.driverCategory !== undefined) updateData.driverCategory = payload.driverCategory;
    if (payload.yearsExperience !== undefined) updateData.yearsExperience = payload.yearsExperience;
    if (payload.biography !== undefined) updateData.biography = payload.biography;
    if (payload.dailyRateRwf !== undefined) updateData.dailyRateRwf = new Prisma.Decimal(payload.dailyRateRwf);
    if (payload.hourlyRateRwf !== undefined) updateData.hourlyRateRwf = new Prisma.Decimal(payload.hourlyRateRwf);
    if (payload.weeklyRateRwf !== undefined) updateData.weeklyRateRwf = new Prisma.Decimal(payload.weeklyRateRwf);
    if (payload.monthlyRateRwf !== undefined) updateData.monthlyRateRwf = new Prisma.Decimal(payload.monthlyRateRwf);
    if (payload.primaryCity !== undefined) updateData.primaryCity = payload.primaryCity.trim();
    if (payload.languages !== undefined) updateData.languages = payload.languages;
    if (payload.categories !== undefined) updateData.categories = payload.categories;
    if (payload.vehicleTypes !== undefined) updateData.vehicleTypes = payload.vehicleTypes;
    if (payload.certifications !== undefined) updateData.certifications = payload.certifications;
    if (payload.serviceAreas !== undefined) updateData.serviceAreas = payload.serviceAreas;
    if (payload.licenseCategories !== undefined) updateData.licenseCategories = payload.licenseCategories;
    if (payload.transmission !== undefined) updateData.transmission = payload.transmission;
    if (payload.addressText !== undefined) updateData.addressText = payload.addressText;
    if (payload.idDocumentUrl !== undefined) updateData.idDocumentUrl = payload.idDocumentUrl;
    if (payload.licenseDocumentUrl !== undefined) updateData.licenseDocumentUrl = payload.licenseDocumentUrl;
    if (payload.availabilityCalendar !== undefined) {
      updateData.availabilityCalendar = payload.availabilityCalendar as unknown as Prisma.JsonArray;
    }

    this.applyReverificationAfterProfileChange(profile.status, updateData);

    const shouldUpdateCityLocation = payload.primaryCity !== undefined;
    const coordinates = shouldUpdateCityLocation
      ? await this.geocodePrimaryCity(payload.primaryCity ?? profile.primaryCity)
      : undefined;

    const updated = await prisma.$transaction(async (tx) => {
      await tx.driverProfile.update({
        where: { id: profile.id },
        data: updateData,
      });

      if (coordinates) {
        await this.setPrimaryCityLocation(profile.id, coordinates.latitude, coordinates.longitude, tx);
      }

      if (payload.phone || payload.profilePhotoUrl) {
        await tx.user.update({
          where: { id: user.id },
          data: {
            ...(payload.phone ? { phone: payload.phone } : {}),
            ...(payload.profilePhotoUrl ? { avatarUrl: payload.profilePhotoUrl } : {}),
          },
        });
      }

      return tx.driverProfile.findUnique({
        where: { id: profile.id },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
              trustScore: true,
              phone: true,
            },
          },
        },
      });
    });

    if (!updated) {
      throw new NotFoundException('Driver profile not found after update.');
    }

    return this.mapProfile(updated, true);
  }

  async submitForReview(authUser: AuthenticatedUser, agreement: ProviderAgreementDto) {
    const user = await this.requireDriver(authUser.clerkUserId);
    await assertAndRecordProviderAgreement(user.id, agreement);
    const profile = await prisma.driverProfile.findUnique({
      where: { userId: user.id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            trustScore: true,
            phone: true,
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Driver profile not found. Complete the form first.');
    }

    if (profile.status === DriverProfileStatus.pending_approval) {
      throw new BadRequestException('Your application is already pending review.');
    }

    assertDriverProfileReadyForReview(profile);

    const updated = await prisma.driverProfile.update({
      where: { id: profile.id },
      data: {
        status: DriverProfileStatus.pending_approval,
        submittedAt: new Date(),
        rejectionReason: null,
        reviewedAt: null,
        adminVerifiedAt: null,
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            trustScore: true,
            phone: true,
          },
        },
      },
    });

    return this.mapProfile(updated, true);
  }

  async getMyProfile(authUser: AuthenticatedUser) {
    const user = await this.requireDriver(authUser.clerkUserId);
    const profile = await prisma.driverProfile.findUnique({
      where: { userId: user.id },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            trustScore: true,
            phone: true,
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Driver profile not found.');
    }

    const bookingGroups = await prisma.driverBooking.groupBy({
      by: ['status'],
      where: {
        driverId: user.id,
      },
      _count: { _all: true },
    });

    const bookingStats = {
      total: 0,
      pending: 0,
      confirmed: 0,
      active: 0,
      completed: 0,
    };

    for (const group of bookingGroups) {
      const count = group._count._all;
      bookingStats.total += count;
      if (group.status === BookingStatus.pending) bookingStats.pending += count;
      if (group.status === BookingStatus.confirmed) bookingStats.confirmed += count;
      if (group.status === BookingStatus.active) bookingStats.active += count;
      if (COMPLETED_DRIVER_BOOKING_STATUSES.has(group.status)) bookingStats.completed += count;
    }

    return {
      ...this.mapProfile(profile, true),
      bookingStats,
    };
  }

  async setMarketplaceVisibility(authUser: AuthenticatedUser, target: MarketplaceVisibilityStatus) {
    const user = await this.requireDriver(authUser.clerkUserId);
    const profile = await prisma.driverProfile.findUnique({ where: { userId: user.id } });
    if (!profile) {
      throw new NotFoundException('Driver profile not found.');
    }
    const updated = await prisma.driverProfile.update({
      where: { id: profile.id },
      data: {
        marketplaceVisibility: target as MarketplaceVisibility,
        manualOccupancyHold: target === 'booked',
      },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            trustScore: true,
            phone: true,
          },
        },
      },
    });
    if (target === 'active') {
      await syncDriverBookedStatus(user.id);
      const refreshed = await prisma.driverProfile.findUnique({
        where: { id: profile.id },
        include: {
          user: {
            select: {
              id: true,
              fullName: true,
              avatarUrl: true,
              trustScore: true,
              phone: true,
            },
          },
        },
      });
      if (refreshed) return this.mapProfile(refreshed, true);
    }
    return this.mapProfile(updated, true);
  }

  async getAvailability(profileId: string, month: string) {
    const profile = await prisma.driverProfile.findUnique({
      where: { id: profileId },
      select: {
        id: true,
        userId: true,
        status: true,
        availabilityCalendar: true,
      },
    });

    if (!profile || profile.status !== DriverProfileStatus.approved) {
      throw new NotFoundException('Driver profile not found.');
    }

    const [yearPart, monthPart] = month.split('-');
    const year = Number(yearPart);
    const monthIndex = Number(monthPart) - 1;
    const monthStart = new Date(Date.UTC(year, monthIndex, 1, 0, 0, 0));
    const monthEnd = new Date(Date.UTC(year, monthIndex + 1, 1, 0, 0, 0));

    const bookings = await prisma.driverBooking.findMany({
      where: {
        driverId: profile.userId,
        status: { in: [BookingStatus.confirmed, BookingStatus.active] },
        startAt: { lt: monthEnd },
        endAt: { gt: monthStart },
      },
      select: {
        id: true,
        startAt: true,
        endAt: true,
        status: true,
      },
      orderBy: { startAt: 'asc' },
    });

    type BlockRange = { from?: string; to?: string; startDate?: string; endDate?: string };
    const calendarRaw = profile.availabilityCalendar;
    const calendarBlocks = Array.isArray(calendarRaw) ? (calendarRaw as BlockRange[]) : [];

    const blockedFromProfile = calendarBlocks
      .map((block) => {
        const startIso = block.from ?? block.startDate;
        const endIso = block.to ?? block.endDate;
        if (!startIso || !endIso) return null;
        const start = new Date(startIso);
        const end = new Date(endIso);
        if (Number.isNaN(start.getTime()) || Number.isNaN(end.getTime()) || end <= start) return null;
        if (end <= monthStart || start >= monthEnd) return null;
        return {
          bookingId: `block-${startIso}-${endIso}`,
          startDate: start.toISOString(),
          endDate: end.toISOString(),
          status: 'blocked',
        };
      })
      .filter((row): row is NonNullable<typeof row> => row !== null);

    const bookedRanges = [
      ...bookings.map((booking) => ({
        bookingId: booking.id,
        startDate: booking.startAt.toISOString(),
        endDate: booking.endAt.toISOString(),
        status: booking.status,
      })),
      ...blockedFromProfile,
    ].sort((a, b) => new Date(a.startDate).getTime() - new Date(b.startDate).getTime());

    return {
      driverProfileId: profileId,
      month,
      bookedRanges,
    };
  }

  async getById(profileId: string, authUser?: AuthenticatedUser) {
    const profile = await prisma.driverProfile.findUnique({
      where: { id: profileId },
      include: {
        user: {
          select: {
            id: true,
            fullName: true,
            avatarUrl: true,
            trustScore: true,
            phone: true,
          },
        },
      },
    });

    if (!profile) {
      throw new NotFoundException('Driver profile not found.');
    }

    const caller = authUser
      ? await prisma.user.findUnique({ where: { clerkId: authUser.clerkUserId }, select: { id: true } })
      : null;
    const isSelf = caller?.id === profile.userId;

    if (profile.status !== DriverProfileStatus.approved && !isSelf) {
      throw new NotFoundException('Driver profile not found.');
    }
    let bookingConfirmed = false;
    if (caller && !isSelf) {
      const confirmed = await prisma.driverBooking.findFirst({
        where: {
          driverId: profile.userId,
          renterId: caller.id,
          status: { in: [BookingStatus.confirmed, BookingStatus.active, BookingStatus.completed, BookingStatus.auto_completed] },
        },
        select: { id: true },
      });
      bookingConfirmed = confirmed !== null;
    }
    const showContact =
      isSelf ||
      bookingConfirmed ||
      profile.status === DriverProfileStatus.approved;
    return this.mapProfile(profile, Boolean(authUser), {
      showContact,
      showHomeAddress: isSelf,
      isBookedNow:
        profile.marketplaceVisibility === MarketplaceVisibility.booked ||
        (await driverIsBookedNow(profile.userId)),
    });
  }

  private async requireDriver(clerkUserId: string): Promise<User> {
    const user = await prisma.user.findUnique({
      where: { clerkId: clerkUserId },
      include: {
        roles: {
          select: {
            role: true,
          },
        },
      },
    });

    if (!user) {
      throw new UnauthorizedException('User not found. Sync your account first.');
    }

    const hasDriverRole = user.primaryRole === 'driver' || user.roles.some((item) => item.role === 'driver');
    if (!hasDriverRole) {
      throw new ForbiddenException('Only users with the driver role can manage driver profiles.');
    }

    return user;
  }

  /** Approved/rejected edits go back to the admin queue; pending edits refresh submittedAt. */
  private applyReverificationAfterProfileChange(
    currentStatus: DriverProfileStatus,
    updateData: Prisma.DriverProfileUpdateInput,
  ) {
    if (
      currentStatus === DriverProfileStatus.approved ||
      currentStatus === DriverProfileStatus.rejected
    ) {
      updateData.status = DriverProfileStatus.pending_approval;
      updateData.submittedAt = new Date();
      updateData.rejectionReason = null;
      updateData.reviewedAt = null;
      updateData.adminVerifiedAt = null;
      return;
    }
    if (currentStatus === DriverProfileStatus.pending_approval) {
      updateData.submittedAt = new Date();
    }
  }

  private mapProfile(
    profile: DriverProfileWithUser,
    includeExactRates: boolean,
    extras?: { showContact?: boolean; showHomeAddress?: boolean; isBookedNow?: boolean },
  ) {
    const dailyRate = Number(profile.dailyRateRwf);
    const hourlyRate = profile.hourlyRateRwf ? Number(profile.hourlyRateRwf) : null;
    const weeklyRate = profile.weeklyRateRwf ? Number(profile.weeklyRateRwf) : null;
    const monthlyRate = profile.monthlyRateRwf ? Number(profile.monthlyRateRwf) : null;
    const showContact = extras?.showContact ?? includeExactRates;

    return {
      id: profile.id,
      userId: profile.userId,
      fullName: profile.user.fullName,
      phone: showContact ? profile.user.phone ?? null : null,
      isBookedNow: extras?.isBookedNow ?? false,
      profilePhotoUrl: profile.user.avatarUrl,
      driverCategory: profile.driverCategory,
      yearsExperience: profile.yearsExperience,
      biography: profile.biography,
      primaryCity: profile.primaryCity,
      languages: profile.languages,
      categories: profile.categories,
      vehicleTypes: profile.vehicleTypes,
      certifications: profile.certifications,
      serviceAreas: profile.serviceAreas,
      licenseCategories: profile.licenseCategories,
      transmission: profile.transmission,
      addressText: extras?.showHomeAddress ? profile.addressText : null,
      idDocumentUrl: includeExactRates || extras?.showContact ? profile.idDocumentUrl : null,
      licenseDocumentUrl: includeExactRates || extras?.showContact ? profile.licenseDocumentUrl : null,
      status: profile.status,
      verified: profile.adminVerifiedAt != null,
      marketplaceVisibility: profile.marketplaceVisibility,
      rejectionReason: includeExactRates ? profile.rejectionReason : null,
      submittedAt: includeExactRates ? profile.submittedAt : null,
      reviewedAt: includeExactRates ? profile.reviewedAt : null,
      availabilityCalendar: profile.availabilityCalendar,
      rating: profile.rating ? Number(profile.rating) : null,
      completedTrips: profile.completedTrips,
      createdAt: profile.createdAt,
      updatedAt: profile.updatedAt,
      dailyRateRwf: dailyRate,
      hourlyRateRwf: hourlyRate,
      weeklyRateRwf: weeklyRate,
      monthlyRateRwf: monthlyRate,
    };
  }

  private validateAvailabilityCalendar(value: unknown) {
    if (!Array.isArray(value)) {
      throw new BadRequestException('availabilityCalendar must be an array.');
    }

    for (const range of value) {
      const from = (range as { from?: string })?.from;
      const to = (range as { to?: string })?.to;

      if (!from || !to) {
        throw new BadRequestException('Each unavailable range must include from and to values.');
      }

      const fromDate = new Date(from);
      const toDate = new Date(to);
      if (Number.isNaN(fromDate.getTime()) || Number.isNaN(toDate.getTime())) {
        throw new BadRequestException('availabilityCalendar ranges must contain valid ISO date strings.');
      }
      if (fromDate >= toDate) {
        throw new BadRequestException('availabilityCalendar range "to" must be after "from".');
      }
    }
  }

  private async geocodePrimaryCity(city: string): Promise<{ latitude: number; longitude: number }> {
    const trimmedCity = city.trim();
    if (!trimmedCity) {
      throw new BadRequestException('primaryCity is required.');
    }
    const { geocode } = await import('../geocoding/nominatim.service');
    return geocode(trimmedCity);
  }

  private async setPrimaryCityLocation(
    profileId: string,
    latitude: number,
    longitude: number,
    db: Prisma.TransactionClient | typeof prisma = prisma,
  ) {
    await db.$executeRaw(Prisma.sql`
      UPDATE driver_profiles
      SET primary_city_location = ST_SetSRID(ST_MakePoint(${longitude}, ${latitude}), 4326)::geography
      WHERE id = ${profileId}::uuid
    `);
  }
}
