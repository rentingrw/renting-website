'use client';

import { useAuth } from '@clerk/nextjs';
import { ChevronDown, UserRound, X } from 'lucide-react';
import Link from 'next/link';
import { useSearchParams } from 'next/navigation';
import { useTranslations } from 'next-intl';
import { useEffect, useState, type ReactNode } from 'react';

import { AppHeader } from '@/components/web/app-header';
import { AddressInput } from '@/components/web/address-input';
import { DriverListingCard } from '@/components/web/driver-listing-card';
import { useFavoriteIds } from '@/components/web/favorite-button';
import { compactRwf, FilterRange, FilterSlider } from '@/components/web/listing-filter-rail';
import { SiteFooter } from '@/components/web/site-footer';
import { isSupportedLocale, routing, type SupportedLocale } from '@/i18n/routing';
import { getMe, searchMarketplace, type DriverCategory, type SearchDriver } from '@/lib/api';

const LICENSE_CATEGORIES = ['A', 'B', 'C', 'D', 'E', 'F'];
const DRIVER_CATEGORIES: DriverCategory[] = ['city', 'outstation', 'airport', 'chauffeur', 'tour_guide', 'delivery'];
const PAGE_SIZE = 20;
const DRIVER_PRICE = { min: 10_000, max: 150_000, step: 5_000 };
const DRIVER_PRICE_PRESETS = {
  low: { min: 10_000, max: 40_000 },
  mid: { min: 40_000, max: 80_000 },
  high: { min: 80_000, max: 150_000 },
} as const;

type ListingSort = 'price_asc' | 'price_desc' | '';

function DriverCardSkeleton() {
  return (
    <div className="overflow-hidden rounded-2xl border border-border bg-card animate-pulse">
      <div className="aspect-[4/5] w-full bg-muted" />
      <div className="space-y-2 p-4">
        <div className="h-4 w-24 rounded-full bg-muted" />
        <div className="h-5 w-32 rounded bg-muted" />
        <div className="h-6 w-28 rounded-full bg-muted" />
        <div className="mt-4 border-t border-border pt-3">
          <div className="h-6 w-36 rounded bg-muted" />
        </div>
      </div>
    </div>
  );
}

export default function DriversPage({ params }: { params: Promise<{ locale: string }> }) {
  const t = useTranslations('web');
  const { isSignedIn, getToken } = useAuth();
  const searchParams = useSearchParams();
  const [locale, setLocale] = useState<SupportedLocale>(routing.defaultLocale);
  const [location, setLocation] = useState(searchParams.get('location') ?? '');
  const [latitude, setLatitude] = useState<number | null>(null);
  const [longitude, setLongitude] = useState<number | null>(null);
  const [driverTransmission, setDriverTransmission] = useState<'Manual' | 'Automatic' | null>(null);
  const [driverLicenseCategory, setDriverLicenseCategory] = useState<string | null>(null);
  const [driverCategory, setDriverCategory] = useState<DriverCategory | ''>('');
  const [experienceMin, setExperienceMin] = useState(0);
  const [priceMin, setPriceMin] = useState(DRIVER_PRICE.min);
  const [priceMax, setPriceMax] = useState(DRIVER_PRICE.max);
  const [availableNow, setAvailableNow] = useState(false);
  const [sort, setSort] = useState<ListingSort>('');
  const [drivers, setDrivers] = useState<SearchDriver[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [offset, setOffset] = useState(0);
  const [hasMore, setHasMore] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [showBecomeDriver, setShowBecomeDriver] = useState(false);
  const driverFavorites = useFavoriteIds('driver');

  useEffect(() => {
    let cancelled = false;
    async function loadViewer() {
      if (isSignedIn == null) return;
      if (!isSignedIn) {
        if (!cancelled) setShowBecomeDriver(true);
        return;
      }
      const token = await getToken();
      if (!token) {
        if (!cancelled) setShowBecomeDriver(true);
        return;
      }
      try {
        const me = await getMe(token);
        if (!cancelled) setShowBecomeDriver(!me?.hasDriverProfile);
      } catch {
        if (!cancelled) setShowBecomeDriver(true);
      }
    }
    void loadViewer();
    return () => {
      cancelled = true;
    };
  }, [getToken, isSignedIn]);

  function searchArgs(nextOffset: number) {
    return {
      type: 'drivers' as const,
      location: location.trim() || undefined,
      latitude: latitude ?? undefined,
      longitude: longitude ?? undefined,
      driverTransmission: driverTransmission ?? undefined,
      driverLicenseCategory: driverLicenseCategory ?? undefined,
      driverCategory: driverCategory || undefined,
      experienceMin: experienceMin > 0 ? experienceMin : undefined,
      priceMin: priceMin > DRIVER_PRICE.min ? priceMin : undefined,
      priceMax: priceMax < DRIVER_PRICE.max ? priceMax : undefined,
      availableNow: availableNow || undefined,
      sort: sort || undefined,
      limit: PAGE_SIZE,
      offset: nextOffset,
    };
  }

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
          setDrivers(data.drivers);
          setHasMore(Boolean(data.pagination?.hasMoreDrivers));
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
  }, [availableNow, driverCategory, driverLicenseCategory, driverTransmission, experienceMin, location, latitude, longitude, priceMax, priceMin, sort, t]);

  async function handleLoadMore() {
    const nextOffset = offset + PAGE_SIZE;
    setLoadingMore(true);
    try {
      const data = await searchMarketplace(searchArgs(nextOffset));
      setDrivers((prev) => [...prev, ...data.drivers]);
      setOffset(nextOffset);
      setHasMore(Boolean(data.pagination?.hasMoreDrivers));
    } catch (e) {
      setError(e instanceof Error ? e.message : t('search.error'));
    } finally {
      setLoadingMore(false);
    }
  }

  function applyPricePreset(key: keyof typeof DRIVER_PRICE_PRESETS) {
    const preset = DRIVER_PRICE_PRESETS[key];
    if (priceMin === preset.min && priceMax === preset.max) {
      setPriceMin(DRIVER_PRICE.min);
      setPriceMax(DRIVER_PRICE.max);
      return;
    }
    setPriceMin(preset.min);
    setPriceMax(preset.max);
  }

  function categoryLabel(category: DriverCategory) {
    if (category === 'tour_guide') return t('filters.tourGuide');
    return t(`filters.${category}` as 'filters.city');
  }

  useEffect(() => {
    setLocation(searchParams.get('location') ?? '');
  }, [searchParams]);

  function clearFilters() {
    setLocation('');
    setLatitude(null);
    setLongitude(null);
    setDriverTransmission(null);
    setDriverLicenseCategory(null);
    setDriverCategory('');
    setExperienceMin(0);
    setPriceMin(DRIVER_PRICE.min);
    setPriceMax(DRIVER_PRICE.max);
    setAvailableNow(false);
    setSort('');
  }

  const appliedFilters: Array<{ id: string; label: string; clear: () => void }> = [];
  if (location.trim()) {
    appliedFilters.push({
      id: 'location',
      label: location.trim(),
      clear: () => { setLocation(''); setLatitude(null); setLongitude(null); },
    });
  }
  if (availableNow) appliedFilters.push({ id: 'available', label: t('listing.available'), clear: () => setAvailableNow(false) });
  if (driverCategory) appliedFilters.push({ id: 'category', label: categoryLabel(driverCategory), clear: () => setDriverCategory('') });
  if (driverTransmission) {
    appliedFilters.push({
      id: 'transmission',
      label: driverTransmission === 'Manual' ? t('listing.manual') : t('listing.automatic'),
      clear: () => setDriverTransmission(null),
    });
  }
  if (driverLicenseCategory) {
    appliedFilters.push({
      id: 'license',
      label: `${t('listing.licenseCategory')} ${driverLicenseCategory}`,
      clear: () => setDriverLicenseCategory(null),
    });
  }
  if (experienceMin > 0) {
    appliedFilters.push({
      id: 'experience',
      label: t('filters.experienceValue', { years: experienceMin }),
      clear: () => setExperienceMin(0),
    });
  }
  if (priceMin > DRIVER_PRICE.min || priceMax < DRIVER_PRICE.max) {
    appliedFilters.push({
      id: 'price',
      label: `${compactRwf(priceMin)} – ${compactRwf(priceMax)}`,
      clear: () => { setPriceMin(DRIVER_PRICE.min); setPriceMax(DRIVER_PRICE.max); },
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
                  const preset = DRIVER_PRICE_PRESETS[key];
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
                  min={DRIVER_PRICE.min}
                  max={DRIVER_PRICE.max}
                  step={DRIVER_PRICE.step}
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

            <FilterGroup title={t('filters.driverCategory')}>
              <div className="flex flex-wrap gap-1.5">
                {DRIVER_CATEGORIES.map((category) => (
                  <FilterChoice
                    key={category}
                    active={driverCategory === category}
                    onClick={() => setDriverCategory((prev) => (prev === category ? '' : category))}
                  >
                    {categoryLabel(category)}
                  </FilterChoice>
                ))}
              </div>
            </FilterGroup>

            <FilterGroup title={t('filters.transmission')}>
              <div className="flex flex-wrap gap-1.5">
                {(['Manual', 'Automatic'] as const).map((value) => (
                  <FilterChoice
                    key={value}
                    active={driverTransmission === value}
                    onClick={() => setDriverTransmission((prev) => (prev === value ? null : value))}
                  >
                    {value === 'Manual' ? t('listing.manual') : t('listing.automatic')}
                  </FilterChoice>
                ))}
              </div>
            </FilterGroup>

            <FilterGroup title={t('listing.licenseCategory')}>
              <div className="flex flex-wrap gap-1.5">
                {LICENSE_CATEGORIES.map((cat) => (
                  <FilterChoice
                    key={cat}
                    active={driverLicenseCategory === cat}
                    onClick={() => setDriverLicenseCategory((prev) => (prev === cat ? null : cat))}
                  >
                    {cat}
                  </FilterChoice>
                ))}
              </div>
            </FilterGroup>

            <FilterGroup title={t('filters.experience')}>
              <FilterSlider
                tone="light"
                label={t('filters.experience')}
                min={0}
                max={20}
                value={experienceMin}
                onChange={setExperienceMin}
                format={(value) => t('filters.experienceValue', { years: value })}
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
              <h1 className="font-display text-2xl font-bold tracking-tight text-ink">{t('tabs.drivers')}</h1>
              <p className="mt-1 text-sm text-muted-foreground">
                {loading ? t('search.loading') : t('search.resultsCount', { count: drivers.length })}
              </p>
            </div>
            {showBecomeDriver ? (
              <Link
                href={`/${locale}/onboard/driver`}
                className="inline-flex shrink-0 items-center rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white transition hover:bg-brand-bright"
              >
                {t('app.overview.addDriver')}
              </Link>
            ) : null}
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
              [...Array(8)].map((_, i) => <DriverCardSkeleton key={i} />)
            ) : (
              drivers.map((driver) => (
                <DriverListingCard
                  key={driver.id}
                  driver={driver}
                  locale={locale}
                  size="medium"
                  favorited={driverFavorites.ids.has(driver.id)}
                  onFavoriteChange={(next) => driverFavorites.setFavorited(driver.id, next)}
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

          {!loading && drivers.length === 0 ? (
            <div className="flex flex-col items-center justify-center py-20 text-center">
              <UserRound className="h-10 w-10 text-muted-foreground" />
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
