'use client';

import { useAuth } from '@clerk/nextjs';
import { ChevronDown, Truck, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState, type ReactNode } from 'react';

import { AppHeader } from '@/components/web/app-header';
import { FilterSlider } from '@/components/web/listing-filter-rail';
import { SiteFooter } from '@/components/web/site-footer';
import { TaxiListingCard } from '@/components/web/taxi-listing-card';
import { isSupportedLocale, routing, type SupportedLocale } from '@/i18n/routing';
import { getMe } from '@/lib/api';
import { citiesFromText } from '@/lib/home-board';

type TaxiDriversPageProps = {
  params: Promise<{ locale: string }>;
};

type TaxiDriver = {
  id: string;
  fullName: string;
  phone: string;
  city: string;
  seats: number;
  details?: string | null;
  carModel?: string | null;
  vehicleType?: string | null;
  photos?: string[];
  photoUrl?: string | null;
  profilePhotoUrl?: string | null;
  status?: string | null;
};

const TAXI_TYPES = ['sedan', 'suv', 'hatchback', 'van'] as const;
const SEATS_FLOOR = 1;
const SEATS_CEILING = 8;

/** Major cities named on the taxi, so "Kigali, Musanze" counts in both. */
function placesOf(taxi: TaxiDriver) {
  return citiesFromText(taxi.city);
}
const TAXI_TYPE_LABELS: Record<(typeof TAXI_TYPES)[number], string> = {
  sedan: 'Sedan',
  suv: 'SUV',
  hatchback: 'Hatchback',
  van: 'Van',
};

export default function TaxiDriversPage({ params }: TaxiDriversPageProps) {
  const t = useTranslations('web');
  const { isSignedIn, getToken } = useAuth();
  const searchParams = useSearchParams();
  const [locale, setLocale] = useState<SupportedLocale>(routing.defaultLocale);
  const [location, setLocation] = useState(searchParams.get('location') ?? '');
  const [seatsMin, setSeatsMin] = useState(SEATS_FLOOR);
  const [vehicleType, setVehicleType] = useState('');
  const [availableOnly, setAvailableOnly] = useState(searchParams.get('available') === '1');
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [drivers, setDrivers] = useState<TaxiDriver[]>([]);
  const [loading, setLoading] = useState(true);
  const [showBecomeTaxi, setShowBecomeTaxi] = useState(false);

  useEffect(() => {
    let cancelled = false;
    async function loadViewer() {
      if (isSignedIn == null) return;
      if (!isSignedIn) {
        if (!cancelled) setShowBecomeTaxi(true);
        return;
      }
      const token = await getToken();
      if (!token) {
        if (!cancelled) setShowBecomeTaxi(true);
        return;
      }
      try {
        const me = await getMe(token);
        if (!cancelled) setShowBecomeTaxi(!me?.hasTaxiProfile);
      } catch {
        if (!cancelled) setShowBecomeTaxi(true);
      }
    }
    void loadViewer();
    return () => {
      cancelled = true;
    };
  }, [getToken, isSignedIn]);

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
    setLocation(searchParams.get('location') ?? '');
    setAvailableOnly(searchParams.get('available') === '1');
  }, [searchParams]);

  useEffect(() => {
    let cancelled = false;
    async function fetchDrivers() {
      setLoading(true);
      try {
        const res = await fetch(`${process.env.NEXT_PUBLIC_API_URL ?? 'http://localhost:3001'}/taxi-drivers`);
        if (res.ok && !cancelled) {
          const data = await res.json() as TaxiDriver[];
          setDrivers(data);
        }
      } catch {
        // silently fail, show empty state
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    void fetchDrivers();
    return () => { cancelled = true; };
  }, []);

  const cityOptions = useMemo(() => {
    const counts = new Map<string, number>();
    for (const taxi of drivers) {
      for (const city of placesOf(taxi)) counts.set(city, (counts.get(city) ?? 0) + 1);
    }
    return [...counts.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]));
  }, [drivers]);

  const filtered = useMemo(
    () =>
      drivers.filter((taxi) => {
        if (location) {
          const places = placesOf(taxi);
          const named = places.length > 0 ? places.includes(location) : taxi.city.toLowerCase().includes(location.toLowerCase());
          if (!named) return false;
        }
        if (taxi.seats < seatsMin) return false;
        if (vehicleType && (taxi.vehicleType ?? '').toLowerCase() !== vehicleType) return false;
        if (availableOnly && taxi.status === 'booked') return false;
        return true;
      }),
    [availableOnly, drivers, location, seatsMin, vehicleType],
  );

  function clearFilters() {
    setLocation('');
    setSeatsMin(SEATS_FLOOR);
    setVehicleType('');
    setAvailableOnly(false);
  }

  const appliedFilters: Array<{ id: string; label: string; clear: () => void }> = [];
  if (location) appliedFilters.push({ id: 'city', label: location, clear: () => setLocation('') });
  if (availableOnly) appliedFilters.push({ id: 'available', label: t('listing.available'), clear: () => setAvailableOnly(false) });
  if (vehicleType) {
    const known = TAXI_TYPES.find((item) => item === vehicleType);
    appliedFilters.push({
      id: 'type',
      label: known ? TAXI_TYPE_LABELS[known] : vehicleType,
      clear: () => setVehicleType(''),
    });
  }
  if (seatsMin > SEATS_FLOOR) {
    appliedFilters.push({
      id: 'seats',
      label: `${t('filters.seats')}: ${t('filters.seatsValue', { count: seatsMin })}`,
      clear: () => setSeatsMin(SEATS_FLOOR),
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
              {cityOptions.length > 0 ? (
                <div className="flex flex-wrap gap-1.5">
                  {cityOptions.map(([city, count]) => (
                    <FilterChoice key={city} active={location === city} onClick={() => setLocation((prev) => (prev === city ? '' : city))}>
                      {city} {count}
                    </FilterChoice>
                  ))}
                </div>
              ) : (
                <p className="text-xs text-muted-foreground">{loading ? t('search.loading') : t('search.noResults')}</p>
              )}
              <button
                type="button"
                role="switch"
                aria-checked={availableOnly}
                onClick={() => setAvailableOnly((current) => !current)}
                className={`mt-3 flex h-10 w-full items-center justify-between rounded-xl border px-3 text-sm font-semibold ${
                  availableOnly ? 'border-emerald-600 bg-emerald-50 text-emerald-800' : 'border-border bg-background text-foreground/80'
                }`}
              >
                {t('listing.available')}
                <span className={`relative h-4 w-7 rounded-full ${availableOnly ? 'bg-emerald-500' : 'bg-foreground/20'}`}>
                  <span className={`absolute top-0.5 h-3 w-3 rounded-full bg-white ${availableOnly ? 'left-3.5' : 'left-0.5'}`} />
                </span>
              </button>
            </FilterGroup>

            <FilterGroup title={t('filters.carType')}>
              <div className="flex flex-wrap gap-1.5">
                {TAXI_TYPES.map((item) => (
                  <FilterChoice
                    key={item}
                    active={vehicleType === item}
                    onClick={() => setVehicleType((prev) => (prev === item ? '' : item))}
                  >
                    {TAXI_TYPE_LABELS[item]}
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
          <header className="flex items-end justify-between gap-3">
            <div>
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink">{t('tabs.taxi')}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {loading ? t('search.loading') : t('search.resultsCount', { count: filtered.length })}
              </p>
            </div>
            {showBecomeTaxi ? (
              <Link
                href={`/${locale}/onboard/taxi`}
                className="inline-flex shrink-0 items-center rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-bright"
              >
                {t('nav.becomeTaxi')}
              </Link>
            ) : null}
          </header>

          {appliedFilters.length > 0 ? (
            <div className="mt-4 flex flex-wrap items-center gap-2">
              {appliedFilters.map((filter) => (
                <button
                  key={filter.id}
                  type="button"
                  onClick={filter.clear}
                  aria-label={t('filters.removeFilter', { label: filter.label })}
                  className="group inline-flex max-w-full items-center gap-1.5 rounded-full border border-ink/15 bg-card py-1.5 pl-3 pr-2 text-sm font-semibold text-ink transition hover:border-ink"
                >
                  <span className="truncate">{filter.label}</span>
                  <span className="flex h-5 w-5 shrink-0 items-center justify-center rounded-full bg-secondary text-foreground/60 transition group-hover:bg-ink group-hover:text-white">
                    <X className="h-3 w-3" strokeWidth={3} />
                  </span>
                </button>
              ))}
            </div>
          ) : null}

          <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {loading ? (
              Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="overflow-hidden rounded-xl border border-border bg-card animate-pulse">
                  <div className="aspect-[5/3] w-full bg-muted" />
                  <div className="h-12 px-3 py-2.5">
                    <div className="h-4 w-2/3 rounded bg-muted" />
                  </div>
                </div>
              ))
            ) : filtered.map((taxi) => (
              <TaxiListingCard key={taxi.id} taxi={taxi} locale={locale} size="medium" />
            ))}
          </div>

          {!loading && filtered.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <Truck className="h-10 w-10 text-muted-foreground" />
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
