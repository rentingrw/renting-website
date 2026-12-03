'use client';

import { Car, ChevronDown, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';

import { AppHeader } from '@/components/web/app-header';
import { AddressInput } from '@/components/web/address-input';
import { CarListingCard } from '@/components/web/car-listing-card';
import { OwnerCarsManageStrip } from '@/components/web/owner-cars-manage-strip';
import { useFavoriteIds } from '@/components/web/favorite-button';
import { compactRwf, FilterRange, FilterSlider } from '@/components/web/listing-filter-rail';
import { SiteFooter } from '@/components/web/site-footer';
import { isSupportedLocale, routing, type SupportedLocale } from '@/i18n/routing';
import { searchMarketplace, type SearchCar, type VehicleType } from '@/lib/api';

const VEHICLE_TYPES: VehicleType[] = ['suv', 'sedan', 'hatchback', 'pickup', 'van', 'truck'];
const VEHICLE_TYPE_LABELS: Record<string, string> = {
  suv: 'SUV', sedan: 'Sedan', hatchback: 'Hatchback', pickup: 'Pickup', van: 'Van', truck: 'Truck',
};
const FUEL_TYPES = ['Petrol', 'Diesel', 'Hybrid', 'Electric'] as const;
const PAGE_SIZE = 20;
const CAR_PRICE = { min: 20_000, max: 250_000, step: 5_000 };
const CAR_PRICE_PRESETS = {
  low: { min: 20_000, max: 80_000 },
  mid: { min: 80_000, max: 150_000 },
  high: { min: 150_000, max: 250_000 },
} as const;
const CURRENT_YEAR = new Date().getFullYear();

type ListingSort = 'price_asc' | 'price_desc' | '';
type Transmission = 'Manual' | 'Automatic' | '';

const SEATS_FLOOR = 2;
const SEATS_CEILING = 12;

/** Filters that links (home shortcuts, shared URLs) can pre-set through the address bar. */
function vehicleTypeFromParam(value: string | null): VehicleType | '' {
  const match = VEHICLE_TYPES.find((item) => item === value?.toLowerCase());
  return match ?? '';
}

function transmissionFromParam(value: string | null): Transmission {
  const lower = value?.toLowerCase();
  if (lower === 'automatic') return 'Automatic';
  if (lower === 'manual') return 'Manual';
  return '';
}

function seatsFromParam(value: string | null): number {
  const seats = Number(value);
  if (!Number.isInteger(seats)) return SEATS_FLOOR;
  return Math.min(SEATS_CEILING, Math.max(SEATS_FLOOR, seats));
}

function CarCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-[1.35rem] border border-border bg-card animate-pulse">
      <div className="aspect-[5/3] bg-muted" />
      <div className="space-y-2 p-3">
        <div className="h-4 w-3/4 rounded bg-muted" />
        <div className="h-3 w-1/2 rounded bg-muted" />
        <div className="h-4 w-28 rounded bg-muted" />
      </div>
    </div>
  );
}

export default function CarsPage({ params }: { params: Promise<{ locale: string }> }) {
  const t = useTranslations('web');
  const searchParams = useSearchParams();
  const [locale, setLocale] = useState<SupportedLocale>(routing.defaultLocale);
  const [location, setLocation] = useState(searchParams.get('location') ?? '');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [brand, setBrand] = useState(searchParams.get('brand') ?? '');
  const [model, setModel] = useState(searchParams.get('model') ?? '');
  const [vehicleType, setVehicleType] = useState<VehicleType | ''>(vehicleTypeFromParam(searchParams.get('vehicleType')));
  const [transmission, setTransmission] = useState<Transmission>(transmissionFromParam(searchParams.get('transmission')));
  const [fuelType, setFuelType] = useState<string>('');
  const [seatsMin, setSeatsMin] = useState(seatsFromParam(searchParams.get('seatsMin')));
  const [yearMin, setYearMin] = useState(2010);
  const [priceMin, setPriceMin] = useState(CAR_PRICE.min);
  const [priceMax, setPriceMax] = useState(CAR_PRICE.max);
  const [availableNow, setAvailableNow] = useState(false);
  const [sort, setSort] = useState<ListingSort>('');
  const [cars, setCars] = useState<SearchCar[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const carFavorites = useFavoriteIds('car');

  function searchArgs(nextOffset: number) {
    return {
      type: 'cars' as const,
      location: location.trim() || undefined,
      latitude: latitude ?? undefined,
      longitude: longitude ?? undefined,
      vehicleType: vehicleType || undefined,
      transmission: transmission || undefined,
      fuelType: fuelType || undefined,
      seatsMin: seatsMin > SEATS_FLOOR ? seatsMin : undefined,
      yearMin: yearMin > 2010 ? yearMin : undefined,
      priceMin: priceMin > CAR_PRICE.min ? priceMin : undefined,
      priceMax: priceMax < CAR_PRICE.max ? priceMax : undefined,
      availableNow: availableNow || undefined,
      brand: brand.trim() || undefined,
      model: model.trim() || undefined,
      sort: sort || undefined,
      limit: PAGE_SIZE,
      offset: nextOffset,
    };
  }

  useEffect(() => {
    setLocation(searchParams.get('location') ?? '');
    setBrand(searchParams.get('brand') ?? '');
    setModel(searchParams.get('model') ?? '');
    setVehicleType(vehicleTypeFromParam(searchParams.get('vehicleType')));
    setTransmission(transmissionFromParam(searchParams.get('transmission')));
    setSeatsMin(seatsFromParam(searchParams.get('seatsMin')));
  }, [searchParams]);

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
    let cancelled = false;
    async function runSearch() {
      setLoading(true);
      setError(null);
      setOffset(0);
      try {
        const data = await searchMarketplace(searchArgs(0));
        if (!cancelled) {
          setCars(data.cars);
          setHasMore(Boolean(data.pagination?.hasMoreCars));
        }
      } catch (e) {
        if (!cancelled) setError(e instanceof Error ? e.message : t('search.error'));
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    runSearch();
    return () => { cancelled = true; };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [availableNow, brand, fuelType, location, latitude, longitude, model, priceMax, priceMin, seatsMin, sort, t, transmission, vehicleType, yearMin]);

  async function handleLoadMore() {
    const nextOffset = offset + PAGE_SIZE;
    setLoadingMore(true);
    try {
      const data = await searchMarketplace(searchArgs(nextOffset));
      setCars((prev) => [...prev, ...data.cars]);
      setOffset(nextOffset);
      setHasMore(Boolean(data.pagination?.hasMoreCars));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('search.error'));
    } finally {
      setLoadingMore(false);
    }
  }

  function applyPricePreset(key: keyof typeof CAR_PRICE_PRESETS) {
    const preset = CAR_PRICE_PRESETS[key];
    if (priceMin === preset.min && priceMax === preset.max) {
      setPriceMin(CAR_PRICE.min);
      setPriceMax(CAR_PRICE.max);
      return;
    }
    setPriceMin(preset.min);
    setPriceMax(preset.max);
  }

  function clearFilters() {
    setLocation('');
    setLatitude(null);
    setLongitude(null);
    setBrand('');
    setModel('');
    setVehicleType('');
    setTransmission('');
    setFuelType('');
    setSeatsMin(SEATS_FLOOR);
    setYearMin(2010);
    setPriceMin(CAR_PRICE.min);
    setPriceMax(CAR_PRICE.max);
    setAvailableNow(false);
    setSort('');
  }

  /** Every filter in force, so the visitor can see why the list looks the way it does and undo one at a time. */
  const appliedFilters: Array<{ id: string; label: string; clear: () => void }> = [];
  if (location.trim()) {
    appliedFilters.push({
      id: 'location',
      label: location.trim(),
      clear: () => { setLocation(''); setLatitude(null); setLongitude(null); },
    });
  }
  if (brand.trim() || model.trim()) {
    appliedFilters.push({
      id: 'model',
      label: [brand.trim(), model.trim()].filter(Boolean).join(' '),
      clear: () => { setBrand(''); setModel(''); },
    });
  }
  if (availableNow) {
    appliedFilters.push({ id: 'available', label: t('listing.available'), clear: () => setAvailableNow(false) });
  }
  if (vehicleType) {
    appliedFilters.push({
      id: 'type',
      label: VEHICLE_TYPE_LABELS[vehicleType] ?? vehicleType,
      clear: () => setVehicleType(''),
    });
  }
  if (transmission) {
    appliedFilters.push({
      id: 'transmission',
      label: transmission === 'Manual' ? t('listing.manual') : t('listing.automatic'),
      clear: () => setTransmission(''),
    });
  }
  if (fuelType) {
    appliedFilters.push({
      id: 'fuel',
      label: t(`filters.${fuelType.toLowerCase()}` as 'filters.petrol'),
      clear: () => setFuelType(''),
    });
  }
  if (seatsMin > SEATS_FLOOR) {
    appliedFilters.push({
      id: 'seats',
      label: `${t('filters.seats')}: ${t('filters.seatsValue', { count: seatsMin })}`,
      clear: () => setSeatsMin(SEATS_FLOOR),
    });
  }
  if (yearMin > 2010) {
    appliedFilters.push({
      id: 'year',
      label: `${t('filters.year')}: ${t('filters.yearValue', { year: yearMin })}`,
      clear: () => setYearMin(2010),
    });
  }
  if (priceMin > CAR_PRICE.min || priceMax < CAR_PRICE.max) {
    appliedFilters.push({
      id: 'price',
      label: `${compactRwf(priceMin)} – ${compactRwf(priceMax)}`,
      clear: () => { setPriceMin(CAR_PRICE.min); setPriceMax(CAR_PRICE.max); },
    });
  }
  if (sort) {
    appliedFilters.push({
      id: 'sort',
      label: sort === 'price_asc' ? t('filters.sortLow') : t('filters.sortHigh'),
      clear: () => setSort(''),
    });
  }

  return (
    <main className="min-h-screen bg-background">
      <AppHeader locale={locale} variant="default" />

      <div className="flex flex-col md:flex-row md:items-start">
        <aside className="border-b border-border bg-card md:sticky md:top-[64px] md:h-[calc(100vh-64px)] md:w-72 md:shrink-0 md:overflow-y-auto md:border-b-0 md:border-r">
          <button
            type="button"
            onClick={() => setFiltersOpen((open) => !open)}
            className="flex w-full items-center justify-between px-4 py-3 text-sm font-semibold text-ink md:hidden"
            aria-expanded={filtersOpen}
          >
            <span>
              {t('filters.title')}
              {appliedFilters.length > 0 ? <span className="ml-2 text-muted-foreground">{appliedFilters.length}</span> : null}
            </span>
            <ChevronDown className={`h-4 w-4 transition ${filtersOpen ? 'rotate-180' : ''}`} />
          </button>
          <div className={`${filtersOpen ? 'block' : 'hidden'} md:block`}>
            <FilterGroup title={t('filters.city')}>
              <AddressInput
                value={location}
                onChange={(v) => { setLocation(v); setLatitude(null); setLongitude(null); }}
                onPlaceSelected={(p) => { setLocation(p.address); setLatitude(p.latitude); setLongitude(p.longitude); }}
                placeholder={t('search.locationPlaceholder')}
                className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm text-ink placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                showLocateMe
              />
            </FilterGroup>

            <FilterGroup title={t('home.boardSort')}>
              <select
                value={sort}
                aria-label={t('home.boardSort')}
                onChange={(event) => setSort(event.target.value as ListingSort)}
                className="h-10 w-full rounded-xl border border-border bg-background px-3 text-sm font-semibold text-ink"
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
                className={`mt-2 flex h-10 w-full items-center justify-between rounded-xl border px-3 text-sm font-semibold ${
                  availableNow ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-border bg-background text-foreground/80'
                }`}
              >
                {t('listing.available')}
                <span className={`relative h-4 w-7 rounded-full ${availableNow ? 'bg-emerald-500' : 'bg-foreground/20'}`}>
                  <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white ${availableNow ? 'left-3.5' : 'left-0.5'}`} />
                </span>
              </button>
            </FilterGroup>

            <FilterGroup title={t('filters.price')}>
              <div className="flex flex-wrap gap-1.5">
                {(['low', 'mid', 'high'] as const).map((key) => {
                  const preset = CAR_PRICE_PRESETS[key];
                  const active = priceMin === preset.min && priceMax === preset.max;
                  return (
                    <FilterChoice key={key} active={active} onClick={() => applyPricePreset(key)}>
                      {`${Math.round(preset.min / 1000)}–${Math.round(preset.max / 1000)}k`}
                    </FilterChoice>
                  );
                })}
              </div>
              <div className="mt-2">
                <FilterRange
                  tone="light"
                  label={t('listing.perDay')}
                  min={CAR_PRICE.min}
                  max={CAR_PRICE.max}
                  step={CAR_PRICE.step}
                  valueMin={priceMin}
                  valueMax={priceMax}
                  onChange={(nextMin, nextMax) => {
                    setPriceMin(nextMin);
                    setPriceMax(nextMax);
                  }}
                  format={compactRwf}
                />
              </div>
            </FilterGroup>

            <FilterGroup title={t('filters.carType')}>
              <div className="flex flex-wrap gap-1.5">
                {VEHICLE_TYPES.map((item) => (
                  <FilterChoice
                    key={item}
                    active={vehicleType === item}
                    onClick={() => setVehicleType((prev) => (prev === item ? '' : item))}
                  >
                    {VEHICLE_TYPE_LABELS[item] ?? item}
                  </FilterChoice>
                ))}
              </div>
            </FilterGroup>

            <FilterGroup title={t('filters.transmission')}>
              <div className="flex flex-wrap gap-1.5">
                {(['Manual', 'Automatic'] as const).map((value) => (
                  <FilterChoice
                    key={value}
                    active={transmission === value}
                    onClick={() => setTransmission((prev) => (prev === value ? '' : value))}
                  >
                    {value === 'Manual' ? t('listing.manual') : t('listing.automatic')}
                  </FilterChoice>
                ))}
              </div>
            </FilterGroup>

            <FilterGroup title={t('filters.fuel')}>
              <div className="flex flex-wrap gap-1.5">
                {FUEL_TYPES.map((item) => (
                  <FilterChoice
                    key={item}
                    active={fuelType === item}
                    onClick={() => setFuelType((prev) => (prev === item ? '' : item))}
                  >
                    {t(`filters.${item.toLowerCase()}` as 'filters.petrol')}
                  </FilterChoice>
                ))}
              </div>
            </FilterGroup>

            <FilterGroup title={t('filters.seats')}>
              <FilterSlider
                tone="light"
                label={t('filters.seats')}
                min={SEATS_FLOOR}
                max={SEATS_CEILING}
                value={seatsMin}
                onChange={setSeatsMin}
                format={(value) => t('filters.seatsValue', { count: value })}
              />
            </FilterGroup>

            <FilterGroup title={t('filters.year')}>
              <FilterSlider
                tone="light"
                label={t('filters.year')}
                min={2010}
                max={CURRENT_YEAR}
                value={yearMin}
                onChange={setYearMin}
                format={(value) => t('filters.yearValue', { year: value })}
              />
            </FilterGroup>

            {appliedFilters.length > 0 ? (
              <div className="border-t border-border px-4 py-3">
                <button type="button" onClick={clearFilters} className="text-sm font-semibold text-ink underline decoration-ink/30 underline-offset-4">
                  {t('search.clearFilters')}
                </button>
              </div>
            ) : null}
          </div>
        </aside>

        <div className="min-w-0 flex-1 px-4 py-6 sm:px-6">
          <OwnerCarsManageStrip locale={locale} />
          <header>
            <h1 className="font-display text-2xl font-bold tracking-tight text-ink">{t('tabs.cars')}</h1>
            <p className="mt-1 text-sm text-muted-foreground">
              {loading ? t('search.loading') : t('search.resultsCount', { count: cars.length })}
            </p>
          </header>
          {error ? (
            <p className="mt-2 rounded-xl bg-red-50 px-3 py-2 text-sm font-semibold text-red-700">{error}</p>
          ) : null}

          {appliedFilters.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {appliedFilters.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  onClick={filter.clear}
                  aria-label={t('filters.removeFilter', { label: filter.label })}
                  className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-ink/15 bg-card py-1.5 pl-3 pr-2 text-sm font-bold text-ink transition hover:border-ink"
                >
                  <span className="truncate">{filter.label}</span>
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground/60 transition group-hover:bg-ink group-hover:text-white">
                    <X className="h-3 w-3" strokeWidth={3} />
                  </span>
                </button>
              ))}
              {appliedFilters.length > 1 ? (
                <button
                  type="button"
                  onClick={clearFilters}
                  className="rounded-full px-2 py-1.5 text-sm font-bold text-foreground/60 underline decoration-2 underline-offset-4 hover:text-ink"
                >
                  {t('search.clearFilters')}
                </button>
              ) : null}
            </div>
          ) : null}

          <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {loading ? (
              [...Array(8)].map((_, i) => <CarCardSkeleton key={i} />)
            ) : (
              cars.map((car) => (
                <CarListingCard
                  key={car.id}
                  car={car}
                  locale={locale}
                  size="medium"
                  favorited={carFavorites.ids.has(car.id)}
                  onFavoriteChange={(next) => carFavorites.setFavorited(car.id, next)}
                />
              ))
            )}
          </div>

          {!loading && hasMore ? (
            <div className="mt-8 flex justify-center">
              <button
                type="button"
                onClick={handleLoadMore}
                disabled={loadingMore}
                className="rounded-full bg-ink px-6 py-2.5 text-sm font-bold text-white hover:bg-ink/90 disabled:opacity-50"
              >
                {loadingMore ? t('search.loadingMore') : t('search.loadMore')}
              </button>
            </div>
          ) : null}

          {!loading && cars.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Car className="h-10 w-10 text-muted-foreground" />
              <h3 className="mt-4 text-lg font-bold text-foreground">{t('search.noResults')}</h3>
              <button
                type="button"
                onClick={clearFilters}
                className="mt-4 rounded-full bg-ink px-5 py-2 text-sm font-bold text-white"
              >
                {t('search.clearFilters')}
              </button>
            </div>
          ) : null}
        </div>
      </div>

      <SiteFooter locale={locale} />
    </main>
  );
}

function FilterGroup({ title, children }: { title: string; children: ReactNode }) {
  return (
    <div className="border-t border-border px-4 py-4 first:border-t-0">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{title}</p>
      <div className="mt-2.5">{children}</div>
    </div>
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
      onClick={onClick}
      aria-pressed={active}
      className={`rounded-full border px-3 py-1.5 text-xs font-semibold transition ${
        active ? 'border-ink bg-ink text-white' : 'border-border bg-background text-foreground/75 hover:border-ink/40'
      }`}
    >
      {children}
    </button>
  );
}
