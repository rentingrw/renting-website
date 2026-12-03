'use client';

import { Car, X } from 'lucide-react';
import dynamic from 'next/dynamic';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { AppHeader } from '@/components/web/app-header';
import { AddressInput } from '@/components/web/address-input';
import { DateField } from '@/components/web/date-field';
import { FavoriteButton, useFavoriteIds } from '@/components/web/favorite-button';
import { InitialsAvatar } from '@/components/web/initials-avatar';
import { MediaImage } from '@/components/web/media-image';
import { ShareMenu } from '@/components/web/share-menu';
import { isSupportedLocale, routing, type SupportedLocale } from '@/i18n/routing';
import {
  searchMarketplace,
  type DriverCategory,
  type SearchCar,
  type SearchDriver,
  type SearchTaxi,
  type SearchType,
  type VehicleType,
} from '@/lib/api';
import { formatCarListingServiceLabel } from '@/lib/car-service-type';
import { formatSearchCarDailyPrice } from '@/lib/car-listing-price';
import { formatCurrencyRwf, formatRange } from '@/lib/format';
import { resolveMapCoordinates } from '@/lib/rwanda-city-coords';

const SearchResultsMap = dynamic(
  () => import('@/components/web/search-results-map').then((m) => ({ default: m.SearchResultsMap })),
  {
    ssr: false,
    loading: () => (
      <div className="absolute inset-0 flex items-center justify-center bg-muted text-sm text-muted-foreground">
        Loading map…
      </div>
    ),
  },
);

type SearchPageProps = {
  params: Promise<{ locale: string }>;
};

type ListingSort = 'price_asc' | 'price_desc' | '';
type Transmission = 'Manual' | 'Automatic' | '';

function transmissionFromParam(value: string | null): Transmission {
  if (!value) return '';
  const lower = value.toLowerCase();
  if (lower === 'automatic') return 'Automatic';
  if (lower === 'manual') return 'Manual';
  return '';
}

const VEHICLE_TYPES: VehicleType[] = ['suv', 'sedan', 'hatchback', 'pickup', 'van', 'truck'];
const VEHICLE_TYPE_LABELS: Record<string, string> = {
  suv: 'SUV', sedan: 'Sedan', hatchback: 'Hatchback', pickup: 'Pickup', van: 'Van', truck: 'Truck',
};
const DRIVER_CATEGORIES: DriverCategory[] = ['city', 'outstation', 'airport', 'chauffeur', 'tour_guide', 'delivery'];
const PAGE_SIZE = 20;

function parseCoordinate(value: string | null): number | null {
  if (!value) return null;
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : null;
}

function isSearchType(value: string | null): value is SearchType {
  return value === 'all' || value === 'cars' || value === 'drivers' || value === 'taxis';
}

function ResultSkeleton() {
  return (
    <div className="flex animate-pulse gap-3 rounded-2xl border border-border bg-white p-2.5">
      <div className="h-14 w-[4.5rem] shrink-0 rounded-xl bg-muted" />
      <div className="min-w-0 flex-1 space-y-2 py-1">
        <div className="h-3.5 w-3/4 rounded bg-muted" />
        <div className="h-3 w-1/2 rounded bg-muted" />
        <div className="h-3.5 w-24 rounded bg-muted" />
      </div>
    </div>
  );
}

export default function SearchPage({ params }: SearchPageProps) {
  const t = useTranslations('web');
  const searchParams = useSearchParams();
  const [locale, setLocale] = useState<SupportedLocale>(routing.defaultLocale);
  const [type, setType] = useState<SearchType>(isSearchType(searchParams.get('type')) ? searchParams.get('type') as SearchType : 'all');
  const [location, setLocation] = useState(searchParams.get('location') ?? '');
  const [latitude, setLatitude] = useState<number | null>(parseCoordinate(searchParams.get('latitude')));
  const [longitude, setLongitude] = useState<number | null>(parseCoordinate(searchParams.get('longitude')));
  const [from, setFrom] = useState(searchParams.get('from') ?? '');
  const [to, setTo] = useState(searchParams.get('to') ?? '');
  const [vehicleType, setVehicleType] = useState<VehicleType | ''>('');
  const [driverCategory, setDriverCategory] = useState<DriverCategory | ''>('');
  const [transmission, setTransmission] = useState<Transmission>(transmissionFromParam(searchParams.get('transmission')));
  const [driverTransmission, setDriverTransmission] = useState<Transmission>(
    transmissionFromParam(searchParams.get('driverTransmission')),
  );
  const [sort, setSort] = useState<ListingSort>('');
  const [cars, setCars] = useState<SearchCar[]>([]);
  const [drivers, setDrivers] = useState<SearchDriver[]>([]);
  const [taxis, setTaxis] = useState<SearchTaxi[]>([]);
  const [offset, setOffset] = useState(0);
  const [hasMoreCars, setHasMoreCars] = useState(false);
  const [hasMoreDrivers, setHasMoreDrivers] = useState(false);
  const [hasMoreTaxis, setHasMoreTaxis] = useState(false);
  const [activePin, setActivePin] = useState<string | null>(null);
  const [mobileView, setMobileView] = useState<'list' | 'map'>('list');
  const [availableNow, setAvailableNow] = useState(false);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const carFavorites = useFavoriteIds('car');
  const driverFavorites = useFavoriteIds('driver');

  const showCars = type === 'all' || type === 'cars';
  const showDrivers = type === 'all' || type === 'drivers';
  const showTaxis = type === 'all' || type === 'taxis';

  useEffect(() => {
    let cancelled = false;
    async function resolveParams() {
      const routeParams = await params;
      if (!cancelled && isSupportedLocale(routeParams.locale)) setLocale(routeParams.locale);
    }
    resolveParams();
    return () => { cancelled = true; };
  }, [params]);

  useEffect(() => {
    const nextType = searchParams.get('type');
    if (isSearchType(nextType)) setType(nextType);
    setLocation(searchParams.get('location') ?? '');
    setLatitude(parseCoordinate(searchParams.get('latitude')));
    setLongitude(parseCoordinate(searchParams.get('longitude')));
    setFrom(searchParams.get('from') ?? '');
    setTo(searchParams.get('to') ?? '');
    setTransmission(transmissionFromParam(searchParams.get('transmission')));
    setDriverTransmission(transmissionFromParam(searchParams.get('driverTransmission')));
  }, [searchParams]);

  function searchArgs(nextOffset: number) {
    return {
      type,
      location: location.trim() || undefined,
      latitude: latitude ?? undefined,
      longitude: longitude ?? undefined,
      from: from || undefined,
      to: to || undefined,
      vehicleType: showCars ? vehicleType || undefined : undefined,
      transmission: showCars ? transmission || undefined : undefined,
      driverCategory: showDrivers ? driverCategory || undefined : undefined,
      driverTransmission: showDrivers ? driverTransmission || undefined : undefined,
      availableNow: availableNow || undefined,
      sort: sort || undefined,
      limit: PAGE_SIZE,
      offset: nextOffset,
    };
  }

  useEffect(() => {
    let cancelled = false;
    async function runSearch() {
      setLoading(true);
      setError(null);
      setOffset(0);
      try {
        const data = await searchMarketplace(searchArgs(0));
        if (!cancelled) {
          setCars(data.cars);
          setDrivers(data.drivers);
          setTaxis(data.taxis ?? []);
          setHasMoreCars(Boolean(data.pagination?.hasMoreCars));
          setHasMoreDrivers(Boolean(data.pagination?.hasMoreDrivers));
          setHasMoreTaxis(Boolean(data.pagination?.hasMoreTaxis));
          setActivePin(data.cars[0]?.id ?? data.drivers[0]?.id ?? data.taxis?.[0]?.id ?? null);
        }
      } catch (searchError) {
        if (!cancelled) setError(searchError instanceof Error ? searchError.message : t('search.error'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    runSearch();
    return () => { cancelled = true; };
    // searchArgs closes over the same fields listed here.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [
    availableNow,
    driverCategory,
    driverTransmission,
    from,
    latitude,
    location,
    longitude,
    showCars,
    showDrivers,
    sort,
    t,
    to,
    transmission,
    type,
    vehicleType,
  ]);

  async function handleLoadMore() {
    const nextOffset = offset + PAGE_SIZE;
    setLoadingMore(true);
    setError(null);
    try {
      const data = await searchMarketplace(searchArgs(nextOffset));
      setCars((prev) => [...prev, ...data.cars]);
      setDrivers((prev) => [...prev, ...data.drivers]);
      setTaxis((prev) => [...prev, ...(data.taxis ?? [])]);
      setOffset(nextOffset);
      setHasMoreCars(Boolean(data.pagination?.hasMoreCars));
      setHasMoreDrivers(Boolean(data.pagination?.hasMoreDrivers));
      setHasMoreTaxis(Boolean(data.pagination?.hasMoreTaxis));
    } catch (searchError) {
      setError(searchError instanceof Error ? searchError.message : t('search.error'));
    } finally {
      setLoadingMore(false);
    }
  }

  function categoryLabel(category: DriverCategory) {
    if (category === 'tour_guide') return t('filters.tourGuide');
    return t(`filters.${category}` as 'filters.city');
  }

  const mergedResults = useMemo(() => {
    return [
      ...(showCars ? cars.map((car) => {
        const dailyPrice = formatSearchCarDailyPrice(car);
        const priceLabel = dailyPrice ? `${dailyPrice}/day` : null;
        const pin = resolveMapCoordinates(car.pickupLatitude, car.pickupLongitude, car.listingCity, car.locationText);
        return {
          id: car.id, label: car.title, address: car.locationText, photo: car.photos?.[0] ?? null,
          priceLabel, href: `/${locale}/cars/${car.id}`, kind: 'car' as const,
          description: [VEHICLE_TYPE_LABELS[car.vehicleType] ?? car.vehicleType, formatCarListingServiceLabel(car.serviceType)].filter(Boolean).join(' · '),
          latitude: pin.latitude, longitude: pin.longitude,
        };
      }) : []),
      ...(showDrivers ? drivers.map((driver) => {
        const priceLabel = driver.dailyRateRwf
          ? formatCurrencyRwf(driver.dailyRateRwf) + '/day'
          : driver.approximateRateRangeRwf
            ? formatRange(driver.approximateRateRangeRwf.daily.min, driver.approximateRateRangeRwf.daily.max) + '/day'
            : null;
        const pin = resolveMapCoordinates(
          driver.primaryCityLatitude,
          driver.primaryCityLongitude,
          driver.primaryCity,
          driver.serviceAreas?.[0],
        );
        return {
          id: driver.id, label: driver.fullName, address: driver.primaryCity, photo: driver.profilePhotoUrl ?? null,
          priceLabel, href: `/${locale}/drivers/${driver.id}`, kind: 'driver' as const,
          description: driver.categories.slice(0, 2).map((category) => categoryLabel(category as DriverCategory)).join(' · '),
          latitude: pin.latitude, longitude: pin.longitude,
        };
      }) : []),
      ...(showTaxis ? taxis.map((taxi) => {
        const bits = [
          taxi.vehicleType,
          taxi.carModel,
          taxi.seats ? `${taxi.seats} seats` : null,
        ].filter(Boolean);
        return {
          id: taxi.id,
          label: taxi.fullName,
          address: taxi.city,
          photo: taxi.profilePhotoUrl ?? taxi.photoUrl ?? taxi.photos?.[0] ?? null,
          priceLabel: taxi.phone,
          href: `/${locale}/taxi-drivers/${taxi.id}`,
          kind: 'taxi' as const,
          description: bits.join(' • '),
          latitude: taxi.cityLatitude,
          longitude: taxi.cityLongitude,
        };
      }) : []),
    ];
  }, [cars, drivers, locale, showCars, showDrivers, showTaxis, t, taxis]);

  useEffect(() => {
    if (!activePin) return;
    document.getElementById(`search-result-${activePin}`)?.scrollIntoView({ block: 'nearest' });
  }, [activePin]);

  const tabs: { value: SearchType; label: string }[] = [
    { value: 'all', label: t('tabs.all') },
    { value: 'cars', label: t('tabs.cars') },
    { value: 'drivers', label: t('tabs.drivers') },
    { value: 'taxis', label: t('tabs.taxi') },
  ];

  const hasMore =
    type === 'all'
      ? hasMoreCars || hasMoreDrivers || hasMoreTaxis
      : type === 'cars'
        ? hasMoreCars
        : type === 'drivers'
          ? hasMoreDrivers
          : hasMoreTaxis;

  const appliedFilters: { id: string; label: string; clear: () => void }[] = [];
  if (availableNow) {
    appliedFilters.push({ id: 'available', label: t('listing.available'), clear: () => setAvailableNow(false) });
  }
  if (showCars && vehicleType) {
    appliedFilters.push({
      id: 'vehicle',
      label: VEHICLE_TYPE_LABELS[vehicleType] ?? vehicleType,
      clear: () => setVehicleType(''),
    });
  }
  if (showDrivers && driverCategory) {
    appliedFilters.push({
      id: 'category',
      label: categoryLabel(driverCategory),
      clear: () => setDriverCategory(''),
    });
  }
  if (showCars && transmission) {
    appliedFilters.push({
      id: 'transmission',
      label: transmission === 'Manual' ? t('listing.manual') : t('listing.automatic'),
      clear: () => setTransmission(''),
    });
  }
  if (showDrivers && driverTransmission) {
    appliedFilters.push({
      id: 'driverTransmission',
      label: driverTransmission === 'Manual' ? t('listing.manual') : t('listing.automatic'),
      clear: () => setDriverTransmission(''),
    });
  }
  if (sort) {
    appliedFilters.push({
      id: 'sort',
      label: sort === 'price_asc' ? t('filters.sortLow') : t('filters.sortHigh'),
      clear: () => setSort(''),
    });
  }

  function clearFilters() {
    setAvailableNow(false);
    setVehicleType('');
    setDriverCategory('');
    setTransmission('');
    setDriverTransmission('');
    setSort('');
  }

  function renderCar(car: SearchCar) {
    const daily = formatSearchCarDailyPrice(car);
    const booked = Boolean(car.isBookedNow) || car.status === 'booked';
    return (
      <ResultRow
        key={car.id}
        id={car.id}
        href={`/${locale}/cars/${car.id}`}
        title={car.title}
        meta={[
          [VEHICLE_TYPE_LABELS[car.vehicleType] ?? car.vehicleType, formatCarListingServiceLabel(car.serviceType)].filter(Boolean).join(' · '),
          car.locationText,
        ].filter(Boolean).join(' · ')}
        price={daily}
        priceSuffix={daily ? t('listing.perDay') : null}
        distance={car.distanceMeters != null ? t('search.kmAway', { km: (car.distanceMeters / 1000).toFixed(1) }) : null}
        booked={booked}
        bookedLabel={t('listing.booked')}
        active={activePin === car.id}
        onActivate={() => setActivePin(car.id)}
        media={
          car.photos?.[0] ? (
            <MediaImage src={car.photos[0]} alt="" fill sizes="72px" className="object-contain" />
          ) : (
            <span className="flex h-full w-full items-center justify-center text-muted-foreground">
              <Car className="h-5 w-5" />
            </span>
          )
        }
        actions={
          <>
            <FavoriteButton
              kind="car"
              id={car.id}
              favorited={carFavorites.ids.has(car.id)}
              onChanged={(next) => carFavorites.setFavorited(car.id, next)}
            />
            <ShareMenu url={`/${locale}/cars/${car.id}`} title={car.title} />
          </>
        }
      />
    );
  }

  function renderDriver(driver: SearchDriver) {
    const price = driver.dailyRateRwf
      ? formatCurrencyRwf(driver.dailyRateRwf)
      : driver.approximateRateRangeRwf
        ? formatRange(driver.approximateRateRangeRwf.daily.min, driver.approximateRateRangeRwf.daily.max)
        : null;
    return (
      <ResultRow
        key={driver.id}
        id={driver.id}
        href={`/${locale}/drivers/${driver.id}`}
        title={driver.fullName}
        meta={[
          driver.categories.slice(0, 2).map((category) => categoryLabel(category as DriverCategory)).join(' · '),
          driver.primaryCity,
        ].filter(Boolean).join(' · ')}
        price={price}
        priceSuffix={price ? t('listing.perDay') : null}
        distance={driver.distanceMeters != null ? t('search.kmAway', { km: (driver.distanceMeters / 1000).toFixed(1) }) : null}
        booked={Boolean(driver.isBookedNow)}
        bookedLabel={t('listing.booked')}
        active={activePin === driver.id}
        onActivate={() => setActivePin(driver.id)}
        media={
          <InitialsAvatar name={driver.fullName} src={driver.profilePhotoUrl} size={56} shape="portrait" className="!h-full !w-full !rounded-xl !border-0" />
        }
        actions={
          <>
            <FavoriteButton
              kind="driver"
              id={driver.id}
              favorited={driverFavorites.ids.has(driver.id)}
              onChanged={(next) => driverFavorites.setFavorited(driver.id, next)}
            />
            <ShareMenu url={`/${locale}/drivers/${driver.id}`} title={driver.fullName} />
          </>
        }
      />
    );
  }

  function renderTaxi(taxi: SearchTaxi) {
    const meta = [taxi.city, taxi.carModel, taxi.seats ? t('listing.seatsCount', { count: taxi.seats }) : null].filter(Boolean).join(' · ');
    return (
      <ResultRow
        key={taxi.id}
        id={taxi.id}
        href={`/${locale}/taxi-drivers/${taxi.id}`}
        title={taxi.fullName}
        meta={meta}
        price={taxi.phone}
        priceSuffix={null}
        distance={taxi.distanceMeters != null ? t('search.kmAway', { km: (taxi.distanceMeters / 1000).toFixed(1) }) : null}
        booked={taxi.status === 'booked'}
        bookedLabel={t('listing.booked')}
        active={activePin === taxi.id}
        onActivate={() => setActivePin(taxi.id)}
        media={
          <InitialsAvatar
            name={taxi.fullName}
            src={taxi.profilePhotoUrl ?? taxi.photoUrl ?? taxi.photos?.[0] ?? null}
            size={56}
            className="!h-full !w-full !border-0"
          />
        }
        actions={<ShareMenu url={`/${locale}/taxi-drivers/${taxi.id}`} title={taxi.fullName} />}
      />
    );
  }

  const groups: { id: string; label: string; nodes: ReactNode[] }[] = [];
  if (showCars && cars.length) groups.push({ id: 'cars', label: t('tabs.cars'), nodes: cars.map(renderCar) });
  if (showDrivers && drivers.length) groups.push({ id: 'drivers', label: t('tabs.drivers'), nodes: drivers.map(renderDriver) });
  if (showTaxis && taxis.length) groups.push({ id: 'taxis', label: t('tabs.taxi'), nodes: taxis.map(renderTaxi) });

  return (
    <main className="flex h-[100dvh] flex-col overflow-hidden bg-background">
      <AppHeader locale={locale} variant="default" />

      <div className="shrink-0 border-b border-border bg-background px-4 py-3">
        <div className="mx-auto flex w-full max-w-[1600px] flex-col gap-2 lg:flex-row lg:items-center">
          <AddressInput
            value={location}
            onChange={(v) => { setLocation(v); setLatitude(null); setLongitude(null); }}
            onPlaceSelected={(p) => { setLocation(p.address); setLatitude(p.latitude); setLongitude(p.longitude); }}
            className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-white px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
            placeholder={t('search.locationPlaceholder')}
            showLocateMe
          />
          <div className="flex flex-wrap gap-2">
            <label className="flex h-10 min-w-[11rem] flex-1 items-center gap-2 rounded-xl border border-border bg-white px-3 text-xs font-medium text-muted-foreground lg:flex-initial">
              <span className="shrink-0">{t('home.from')}</span>
              <DateField
                value={from}
                max={to || undefined}
                onChange={(e) => {
                  const nextFrom = e.target.value;
                  setFrom(nextFrom);
                  if (nextFrom && to && to < nextFrom) setTo(nextFrom);
                }}
                aria-label={t('home.from')}
                className="h-8 w-full min-w-0 border-0 bg-transparent p-0 text-sm font-semibold text-ink focus:outline-none"
              />
            </label>
            <label className="flex h-10 min-w-[11rem] flex-1 items-center gap-2 rounded-xl border border-border bg-white px-3 text-xs font-medium text-muted-foreground lg:flex-initial">
              <span className="shrink-0">{t('home.to')}</span>
              <DateField
                value={to}
                min={from || undefined}
                onChange={(e) => {
                  const nextTo = e.target.value;
                  setTo(nextTo);
                  if (nextTo && from && from > nextTo) setFrom(nextTo);
                }}
                aria-label={t('home.to')}
                className="h-8 w-full min-w-0 border-0 bg-transparent p-0 text-sm font-semibold text-ink focus:outline-none"
              />
            </label>
            <div className="flex h-10 shrink-0 rounded-xl border border-border bg-white p-0.5 md:hidden">
              {(['list', 'map'] as const).map((view) => (
                <button
                  key={view}
                  type="button"
                  onClick={() => setMobileView(view)}
                  className={`rounded-[0.6rem] px-3 text-xs font-semibold ${
                    mobileView === view ? 'bg-ink text-white' : 'text-muted-foreground'
                  }`}
                >
                  {view === 'list' ? t('search.showList') : t('search.showMap')}
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      <div className="grid min-h-0 flex-1 grid-cols-1 md:grid-cols-[400px_1fr]">
        <section className={`${mobileView === 'map' ? 'hidden' : 'flex'} min-h-0 flex-col border-border bg-[#f6f4ef] md:flex md:border-r`}>
          <div className="shrink-0 space-y-3 border-b border-border px-4 py-3">
            <div className="grid grid-cols-4 rounded-xl border border-border bg-white p-1">
              {tabs.map((tab) => (
                <button
                  key={tab.value}
                  type="button"
                  onClick={() => setType(tab.value)}
                  className={`rounded-lg py-1.5 text-[13px] font-semibold ${
                    type === tab.value ? 'bg-ink text-white' : 'text-foreground/70 hover:text-ink'
                  }`}
                >
                  {tab.label}
                </button>
              ))}
            </div>

            <div className="flex gap-2">
              <select
                value={sort}
                aria-label={t('home.boardSort')}
                onChange={(event) => setSort(event.target.value as ListingSort)}
                className="h-10 min-w-0 flex-1 rounded-xl border border-border bg-white px-3 text-sm font-semibold text-ink"
              >
                <option value="">{t('home.sortRecommended')}</option>
                <option value="price_asc">{t('filters.sortLow')}</option>
                <option value="price_desc">{t('filters.sortHigh')}</option>
              </select>
              <button
                type="button"
                role="switch"
                aria-checked={availableNow}
                onClick={() => setAvailableNow((current) => !current)}
                className={`flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-semibold ${
                  availableNow ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-border bg-white text-foreground/80'
                }`}
              >
                {t('listing.available')}
                <span className={`relative h-4 w-7 rounded-full ${availableNow ? 'bg-emerald-500' : 'bg-foreground/20'}`}>
                  <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white ${availableNow ? 'left-3.5' : 'left-0.5'}`} />
                </span>
              </button>
            </div>

            {showCars ? (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('filters.carType')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {VEHICLE_TYPES.map((item) => (
                    <FilterChoice
                      key={item}
                      active={vehicleType === item}
                      onClick={() => setVehicleType((current) => (current === item ? '' : item))}
                    >
                      {VEHICLE_TYPE_LABELS[item] ?? item}
                    </FilterChoice>
                  ))}
                </div>
              </div>
            ) : null}

            {showCars ? (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('filters.transmission')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(['Manual', 'Automatic'] as const).map((value) => (
                    <FilterChoice
                      key={value}
                      active={transmission === value}
                      onClick={() => setTransmission((current) => (current === value ? '' : value))}
                    >
                      {value === 'Manual' ? t('listing.manual') : t('listing.automatic')}
                    </FilterChoice>
                  ))}
                </div>
              </div>
            ) : null}

            {showDrivers ? (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('filters.driverCategory')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {DRIVER_CATEGORIES.map((item) => (
                    <FilterChoice
                      key={item}
                      active={driverCategory === item}
                      onClick={() => setDriverCategory((current) => (current === item ? '' : item))}
                    >
                      {categoryLabel(item)}
                    </FilterChoice>
                  ))}
                </div>
              </div>
            ) : null}

            {showDrivers ? (
              <div>
                <p className="mb-1.5 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('filters.transmission')}</p>
                <div className="flex flex-wrap gap-1.5">
                  {(['Manual', 'Automatic'] as const).map((value) => (
                    <FilterChoice
                      key={value}
                      active={driverTransmission === value}
                      onClick={() => setDriverTransmission((current) => (current === value ? '' : value))}
                    >
                      {value === 'Manual' ? t('listing.manual') : t('listing.automatic')}
                    </FilterChoice>
                  ))}
                </div>
              </div>
            ) : null}

            <div className="flex items-center justify-between gap-3">
              <p className="text-[13px] text-muted-foreground">
                {loading ? t('listing.loadingEllipsis') : t('search.resultsCount', { count: mergedResults.length })}
              </p>
              {appliedFilters.length > 0 ? (
                <button type="button" onClick={clearFilters} className="text-xs font-semibold text-ink underline-offset-2 hover:underline">
                  {t('search.clearFilters')}
                </button>
              ) : null}
            </div>
          </div>

          <div className="min-h-0 flex-1 space-y-4 overflow-y-auto px-4 py-3">
            {appliedFilters.length > 0 ? (
              <div className="flex flex-wrap gap-1.5">
                {appliedFilters.map((filter) => (
                  <button
                    key={filter.id}
                    type="button"
                    onClick={filter.clear}
                    aria-label={t('filters.removeFilter', { label: filter.label })}
                    className="inline-flex items-center gap-1 rounded-full border border-border bg-white py-1 pl-2.5 pr-1.5 text-xs font-medium text-ink"
                  >
                    {filter.label}
                    <X className="h-3 w-3 text-muted-foreground" />
                  </button>
                ))}
              </div>
            ) : null}

            {error ? (
              <p className="rounded-xl border border-red-200 bg-red-50 px-3 py-2 text-xs font-semibold text-red-700">{error}</p>
            ) : null}

            {loading ? (
              <div className="space-y-2">
                {[1, 2, 3, 4, 5].map((i) => <ResultSkeleton key={i} />)}
              </div>
            ) : mergedResults.length === 0 ? (
              <div className="rounded-2xl border border-dashed border-border bg-white px-4 py-10 text-center">
                <p className="text-sm font-semibold text-ink">{t('search.noResults')}</p>
                <p className="mt-1 text-xs text-muted-foreground">{t('search.noResultsHint')}</p>
                {appliedFilters.length > 0 ? (
                  <button
                    type="button"
                    onClick={clearFilters}
                    className="mt-4 rounded-full border border-border px-3 py-1.5 text-xs font-semibold text-ink hover:bg-muted"
                  >
                    {t('search.clearFilters')}
                  </button>
                ) : null}
              </div>
            ) : (
              groups.map((group) => (
                <div key={group.id}>
                  {type === 'all' ? (
                    <h2 className="mb-2 text-sm font-semibold text-ink">{group.label}</h2>
                  ) : null}
                  <div className="space-y-2">{group.nodes}</div>
                </div>
              ))
            )}

            {!loading && hasMore && mergedResults.length > 0 ? (
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="w-full rounded-xl border border-border bg-white py-2.5 text-sm font-semibold text-ink hover:bg-muted disabled:opacity-50"
              >
                {loadingMore ? t('search.loadingMore') : t('search.loadMore')}
              </button>
            ) : null}
          </div>
        </section>

        <section className={`${mobileView === 'list' ? 'hidden' : 'block'} relative min-h-0 md:block`}>
          <SearchResultsMap
            centerHint={location.trim() || undefined}
            centerLatitude={latitude ?? undefined}
            centerLongitude={longitude ?? undefined}
            results={mergedResults}
            activeId={activePin}
            onActiveChange={setActivePin}
            emptyLabel={t('search.mapEmpty')}
            loadingLabel={t('map.loading')}
            viewDetailsLabel={t('map.viewDetails')}
            kindLabels={{
              car: t('map.kindCar'),
              driver: t('map.kindDriver'),
              taxi: t('map.kindTaxi'),
            }}
            legendLabels={{
              car: t('map.legendCars'),
              driver: t('map.legendDrivers'),
              taxi: t('map.legendTaxis'),
            }}
          />
        </section>
      </div>
    </main>
  );
}

function FilterChoice({
  active,
  onClick,
  children,
}: {
  active: boolean;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      aria-pressed={active}
      onClick={onClick}
      className={`rounded-full border px-2.5 py-1 text-xs font-medium transition ${
        active ? 'border-ink bg-ink text-white' : 'border-border bg-white text-foreground/80 hover:border-foreground/30'
      }`}
    >
      {children}
    </button>
  );
}

function ResultRow({
  id,
  href,
  title,
  meta,
  price,
  priceSuffix,
  distance,
  booked,
  bookedLabel,
  active,
  onActivate,
  media,
  actions,
}: {
  id: string;
  href: string;
  title: string;
  meta: string;
  price: string | null;
  priceSuffix: string | null;
  distance: string | null;
  booked: boolean;
  bookedLabel: string;
  active: boolean;
  onActivate: () => void;
  media: ReactNode;
  actions: ReactNode;
}) {
  return (
    <div id={`search-result-${id}`} className="relative">
      <Link href={href} onMouseEnter={onActivate} onFocus={onActivate}>
        <div
          className={`flex gap-3 rounded-2xl border bg-white p-2.5 pr-16 transition ${
            active ? 'border-ink shadow-soft-sm' : 'border-border/80 hover:border-foreground/20'
          }`}
        >
          <div className="relative aspect-[4/3] h-14 w-[4.67rem] shrink-0 overflow-hidden rounded-xl bg-[#0f1413]">
            {media}
          </div>
          <div className="min-w-0 flex-1">
            <p className="truncate text-sm font-bold text-ink">{title}</p>
            <p className="truncate text-xs text-muted-foreground">{meta}</p>
            {distance ? <p className="text-xs text-muted-foreground">{distance}</p> : null}
            <p className="mt-1 flex items-baseline gap-1.5">
              {price ? (
                <span className="text-sm font-bold text-ink">
                  {price}
                  {priceSuffix ? <span className="text-xs font-medium text-muted-foreground"> {priceSuffix}</span> : null}
                </span>
              ) : (
                <span className="text-xs text-muted-foreground">—</span>
              )}
              {booked ? (
                <span className="rounded-full bg-sky-600 px-1.5 py-0.5 text-[10px] font-bold text-white">{bookedLabel}</span>
              ) : null}
            </p>
          </div>
        </div>
      </Link>
      <div className="absolute right-2 top-2 z-10 flex gap-1">{actions}</div>
    </div>
  );
}
