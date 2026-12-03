'use client';

import {
  ArrowRight,
  Car,
  CarTaxiFront,
  ChevronDown,
  Layers,
  Map as MapIcon,
  MapPin,
  PhoneCall,
  RotateCcw,
  Sparkles,
  UserRound,
  Wallet,
} from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useMemo, useState, type ReactNode } from 'react';

import { CarListingCard } from '@/components/web/car-listing-card';
import { DriverListingCard } from '@/components/web/driver-listing-card';
import { compactRwf } from '@/components/web/listing-filter-rail';
import { TaxiListingCard } from '@/components/web/taxi-listing-card';
import type { SupportedLocale } from '@/i18n/routing';
import {
  BUDGET_LOW_MAX_RWF,
  BUDGET_MID_MAX_RWF,
  OTHER_CITY_GROUP,
  countBoardCities,
  countBoardKinds,
  filterBoardItems,
  groupBoardItems,
  sortBoardItems,
  type BoardGroup,
  type BoardGroupBy,
  type BoardItem,
  type BoardKind,
  type BoardSort,
  type BudgetBand,
} from '@/lib/home-board';

type FavoriteStore = {
  ids: Set<string>;
  setFavorited: (id: string, next: boolean) => void;
};

type LiveBoardProps = {
  locale: SupportedLocale;
  items: BoardItem[];
  loading: boolean;
  kind: BoardKind;
  onKindChange: (kind: BoardKind) => void;
  city: string | null;
  onCityChange: (city: string | null) => void;
  carFavorites: FavoriteStore;
  driverFavorites: FavoriteStore;
  /** Full search page (map and dates) for the current choices. */
  mapHref: string;
};

const GROUP_LIMIT = 8;

const KIND_TABS: { id: BoardKind; icon: typeof Car }[] = [
  { id: 'all', icon: Sparkles },
  { id: 'cars', icon: Car },
  { id: 'drivers', icon: UserRound },
  { id: 'taxi', icon: CarTaxiFront },
];

const GROUP_OPTIONS: { id: BoardGroupBy; icon: typeof Car }[] = [
  { id: 'kind', icon: Layers },
  { id: 'city', icon: MapPin },
  { id: 'budget', icon: Wallet },
];

const KIND_GROUP_ICONS: Record<string, typeof Car> = { cars: Car, drivers: UserRound, taxi: CarTaxiFront };
const KIND_LISTING_PATHS: Record<string, string> = { cars: 'cars', drivers: 'drivers', taxi: 'taxi-drivers' };
const SEARCH_TYPE: Record<BoardKind, string | null> = { all: null, cars: 'cars', drivers: 'drivers', taxi: 'taxis' };

export function LiveBoard({
  locale,
  items,
  loading,
  kind,
  onKindChange,
  city,
  onCityChange,
  carFavorites,
  driverFavorites,
  mapHref,
}: LiveBoardProps) {
  const t = useTranslations('web');
  const [availableOnly, setAvailableOnly] = useState(false);
  const [groupBy, setGroupBy] = useState<BoardGroupBy>('kind');
  const [sort, setSort] = useState<BoardSort>('recommended');
  /** Groups the visitor opened in full, keyed by grouping and group. */
  const [expanded, setExpanded] = useState<Set<string>>(new Set());

  // Tab counts ignore the chosen tab; the city list ignores the chosen city. Each shows what a click would give.
  const kindCounts = useMemo(
    () => countBoardKinds(filterBoardItems(items, { kind: 'all', city, availableOnly })),
    [availableOnly, city, items],
  );
  const cityCounts = useMemo(
    () => countBoardCities(filterBoardItems(items, { kind, city: null, availableOnly })),
    [availableOnly, items, kind],
  );
  const cityOptions = useMemo(() => {
    const names = [...cityCounts.entries()].sort((a, b) => b[1].all - a[1].all || a[0].localeCompare(b[0]));
    if (city && !cityCounts.has(city)) names.push([city, { all: 0, cars: 0, drivers: 0, taxi: 0 }]);
    return names;
  }, [city, cityCounts]);

  const visible = useMemo(
    () => sortBoardItems(filterBoardItems(items, { kind, city, availableOnly }), sort),
    [availableOnly, city, items, kind, sort],
  );
  const groups = useMemo(() => groupBoardItems(visible, groupBy), [groupBy, visible]);

  const kindLabels: Record<BoardKind, string> = {
    all: t('tabs.all'),
    cars: t('tabs.cars'),
    drivers: t('tabs.drivers'),
    taxi: t('tabs.taxi'),
  };
  const budgetLabels: Record<BudgetBand, string> = {
    low: t('home.budgetLow', { amount: compactRwf(BUDGET_LOW_MAX_RWF) }),
    mid: t('home.budgetMid', { min: compactRwf(BUDGET_LOW_MAX_RWF), max: compactRwf(BUDGET_MID_MAX_RWF) }),
    high: t('home.budgetHigh', { amount: compactRwf(BUDGET_MID_MAX_RWF) }),
    call: t('home.budgetCall'),
  };

  const filtersChanged = kind !== 'all' || city !== null || availableOnly || sort !== 'recommended' || groupBy !== 'kind';

  function reset() {
    onKindChange('all');
    onCityChange(null);
    setAvailableOnly(false);
    setSort('recommended');
    setGroupBy('kind');
  }

  function describeGroup(group: BoardGroup): { label: string; icon: typeof Car; href: string | null } {
    if (groupBy === 'kind') {
      const query = city ? `?location=${encodeURIComponent(city)}` : '';
      return {
        label: kindLabels[group.id as BoardKind],
        icon: KIND_GROUP_ICONS[group.id] ?? Car,
        href: `/${locale}/${KIND_LISTING_PATHS[group.id]}${query}`,
      };
    }
    if (groupBy === 'budget') {
      return {
        label: budgetLabels[group.id as BudgetBand],
        icon: group.id === 'call' ? PhoneCall : Wallet,
        href: null,
      };
    }
    if (group.id === OTHER_CITY_GROUP) return { label: t('home.boardOtherCity'), icon: MapPin, href: null };
    const params = new URLSearchParams({ location: group.id });
    const type = SEARCH_TYPE[kind];
    if (type) params.set('type', type);
    return { label: group.id, icon: MapPin, href: `/${locale}/search?${params.toString()}` };
  }

  function renderItem(item: BoardItem) {
    if (item.kind === 'car') {
      return (
        <CarListingCard
          key={`car-${item.id}`}
          car={item.car}
          locale={locale}
          favorited={carFavorites.ids.has(item.id)}
          onFavoriteChange={(next) => carFavorites.setFavorited(item.id, next)}
          showBookCta
        />
      );
    }
    if (item.kind === 'driver') {
      return (
        <DriverListingCard
          key={`driver-${item.id}`}
          driver={item.driver}
          locale={locale}
          favorited={driverFavorites.ids.has(item.id)}
          onFavoriteChange={(next) => driverFavorites.setFavorited(item.id, next)}
          showBookCta
        />
      );
    }
    return <TaxiListingCard key={`taxi-${item.id}`} taxi={item.taxi} locale={locale} showContactCta />;
  }

  return (
    <div>
      <div className="flex flex-wrap items-end justify-between gap-x-6 gap-y-3">
        <div>
          <h2 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.7rem]">
            {t('home.boardTitle')}
          </h2>
          <p className="mt-1.5 max-w-md text-sm text-muted-foreground">{t('home.boardSubtitle')}</p>
        </div>
        <Link
          href={mapHref}
          className="group inline-flex items-center gap-2 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold text-ink transition hover:border-ink hover:bg-ink hover:text-white"
        >
          <MapIcon className="h-4 w-4" strokeWidth={2.25} />
          {t('home.boardMapView')}
        </Link>
      </div>

      {/* Filter dock: follows the visitor down the board */}
      <div className="z-30 mt-6 md:sticky md:top-[64px]">
        <div className="rounded-[1.4rem] border border-border bg-card/95 p-2 shadow-[0_12px_30px_-12px_rgba(20,34,31,0.22)] backdrop-blur-md">
          <div className="flex flex-col gap-2 lg:flex-row lg:items-center">
            <div role="tablist" aria-label={t('home.boardShow')} className="grid grid-cols-2 gap-1 rounded-2xl bg-secondary/70 p-1 sm:flex">
              {KIND_TABS.map(({ id, icon: Icon }) => {
                const active = kind === id;
                return (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={active}
                    onClick={() => onKindChange(id)}
                    className={`inline-flex shrink-0 items-center justify-center gap-1.5 rounded-xl px-3 py-1.5 text-[13px] font-semibold transition sm:justify-start ${
                      active ? 'bg-ink text-white shadow' : 'text-foreground/70 hover:bg-card hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-4 w-4" strokeWidth={2.25} />
                    {kindLabels[id]}
                    {!loading ? (
                      <span
                        className={`rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
                          active ? 'bg-white/20 text-white' : 'bg-card text-muted-foreground'
                        }`}
                      >
                        {kindCounts[id]}
                      </span>
                    ) : null}
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center gap-2 lg:ml-auto">
              <DockSelect
                icon={MapPin}
                label={t('filters.city')}
                value={city ?? ''}
                active={city !== null}
                onChange={(value) => onCityChange(value || null)}
              >
                <option value="">{t('home.allRwanda')}</option>
                {cityOptions.map(([name, counts]) => (
                  <option key={name} value={name}>
                    {name} ({counts.all})
                  </option>
                ))}
              </DockSelect>

              <button
                type="button"
                role="switch"
                aria-checked={availableOnly}
                onClick={() => setAvailableOnly((current) => !current)}
                className={`inline-flex h-10 shrink-0 items-center gap-2 rounded-xl border px-3 text-sm font-bold transition ${
                  availableOnly
                    ? 'border-emerald-600 bg-emerald-50 text-emerald-800'
                    : 'border-border bg-card text-foreground/80 hover:border-ink/40'
                }`}
              >
                <span
                  className={`relative h-4 w-7 rounded-full transition-colors ${availableOnly ? 'bg-emerald-500' : 'bg-foreground/20'}`}
                >
                  <span
                    className={`absolute top-0.5 h-3 w-3 rounded-full bg-white transition-all ${
                      availableOnly ? 'left-3.5' : 'left-0.5'
                    }`}
                  />
                </span>
                {t('home.boardAvailableOnly')}
              </button>

              <DockSelect
                label={t('home.boardSort')}
                value={sort}
                active={sort !== 'recommended'}
                onChange={(value) => setSort(value as BoardSort)}
              >
                <option value="recommended">{t('home.sortRecommended')}</option>
                <option value="price_asc">{t('filters.sortLow')}</option>
                <option value="price_desc">{t('filters.sortHigh')}</option>
              </DockSelect>
            </div>
          </div>

          <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-2 border-t border-border/70 px-1.5 pt-2">
            <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
              {t('home.boardGroupBy')}
            </span>
            <div className="flex gap-1">
              {GROUP_OPTIONS.map(({ id, icon: Icon }) => {
                const active = groupBy === id;
                return (
                  <button
                    key={id}
                    type="button"
                    aria-pressed={active}
                    onClick={() => setGroupBy(id)}
                    className={`inline-flex items-center gap-1.5 rounded-full px-3 py-1.5 text-xs font-bold transition ${
                      active ? 'bg-sun text-ink' : 'text-foreground/70 hover:bg-secondary hover:text-foreground'
                    }`}
                  >
                    <Icon className="h-3.5 w-3.5" strokeWidth={2.25} />
                    {t(`home.groupOption.${id}`)}
                  </button>
                );
              })}
            </div>
            <span className="ml-auto text-xs font-semibold tabular-nums text-muted-foreground" aria-live="polite">
              {loading ? t('search.loading') : t('home.boardShowing', { count: visible.length })}
            </span>
            {filtersChanged ? (
              <button
                type="button"
                onClick={reset}
                className="inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-bold text-ink underline decoration-ink/25 underline-offset-4 hover:decoration-ink"
              >
                <RotateCcw className="h-3 w-3" strokeWidth={2.5} />
                {t('home.boardReset')}
              </button>
            ) : null}
          </div>
        </div>
      </div>

      {loading && items.length === 0 ? (
        <BoardRail className="mt-8">
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="animate-pulse overflow-hidden rounded-[1.5rem] border border-border bg-card">
              <div className="aspect-[4/3] bg-muted" />
              <div className="space-y-2.5 p-4">
                <div className="h-4 w-3/4 rounded bg-muted" />
                <div className="h-3 w-1/2 rounded bg-muted" />
                <div className="h-6 w-28 rounded-full bg-muted" />
              </div>
            </div>
          ))}
        </BoardRail>
      ) : groups.length === 0 ? (
        <div className="mt-8 rounded-[1.75rem] border border-dashed border-ink/20 bg-card px-6 py-14 text-center">
          <p className="font-display text-2xl font-extrabold tracking-tight text-ink">
            {city ? t('home.boardEmptyCity', { city }) : t('home.boardEmpty')}
          </p>
          <p className="mx-auto mt-2 max-w-sm text-sm font-medium text-muted-foreground">{t('home.boardEmptyHint')}</p>
          <div className="mt-6 flex flex-wrap items-center justify-center gap-3">
            <button
              type="button"
              onClick={reset}
              className="rounded-full bg-ink px-5 py-2.5 text-sm font-bold text-white transition hover:bg-brand-bright"
            >
              {t('home.boardShowAll')}
            </button>
            <Link
              href={`/${locale}/list-your-car`}
              className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-bold text-ink transition hover:border-ink"
            >
              {t('nav.becomeHoster')}
            </Link>
          </div>
        </div>
      ) : (
        <div className="mt-8 space-y-12">
          {groups.map((group) => {
            const { label, icon: Icon, href } = describeGroup(group);
            const groupKey = `${groupBy}-${group.id}`;
            const shown = expanded.has(groupKey) ? group.items : group.items.slice(0, GROUP_LIMIT);
            const hiddenCount = group.items.length - shown.length;
            return (
              <section key={groupKey} aria-label={label}>
                <div className="flex items-center gap-3">
                  <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-xl bg-ink text-sun">
                    <Icon className="h-4 w-4" strokeWidth={2.25} />
                  </span>
                  <h3 className="font-display text-lg font-bold tracking-tight text-ink">{label}</h3>
                  <span className="rounded-full bg-secondary px-2.5 py-0.5 text-xs font-bold tabular-nums text-foreground/70">
                    {group.items.length}
                  </span>
                  <span className="hidden h-px flex-1 bg-border sm:block" aria-hidden />
                  {href ? (
                    <Link
                      href={href}
                      className="group ml-auto inline-flex shrink-0 items-center gap-1 text-sm font-bold text-ink sm:ml-0"
                    >
                      {t('home.viewAllForModel')}
                      <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2.5} />
                    </Link>
                  ) : null}
                </div>
                <BoardRail className="mt-4">
                  {shown.map((item, index) => (
                    <div key={`${item.kind}-${item.id}`} className="rise-in flex" style={{ animationDelay: `${index * 45}ms` }}>
                      <div className="flex w-full flex-col [&>article]:flex-1">{renderItem(item)}</div>
                    </div>
                  ))}
                </BoardRail>
                {hiddenCount > 0 ? (
                  <div className="mt-5 flex justify-center">
                    <button
                      type="button"
                      onClick={() => setExpanded((current) => new Set(current).add(groupKey))}
                      className="rounded-full border border-border bg-card px-5 py-2.5 text-sm font-bold text-ink transition hover:border-ink hover:bg-ink hover:text-white"
                    >
                      {t('home.boardShowGroup', { count: group.items.length })}
                    </button>
                  </div>
                ) : null}
              </section>
            );
          })}
        </div>
      )}
    </div>
  );
}

/** Swipeable rail on phones, grid from tablet up. */
function BoardRail({ children, className = '' }: { children: ReactNode; className?: string }) {
  return (
    <div
      className={`no-scrollbar -mx-4 flex snap-x snap-mandatory scroll-px-4 gap-3 overflow-x-auto px-4 pb-2 sm:mx-0 sm:grid sm:grid-cols-2 sm:gap-5 sm:overflow-visible sm:px-0 sm:pb-0 lg:grid-cols-4 [&>*]:w-[78%] [&>*]:shrink-0 [&>*]:snap-start sm:[&>*]:w-auto ${className}`}
    >
      {children}
    </div>
  );
}

function DockSelect({
  icon: Icon,
  label,
  value,
  active,
  onChange,
  children,
}: {
  icon?: typeof Car;
  label: string;
  value: string;
  active: boolean;
  onChange: (value: string) => void;
  children: ReactNode;
}) {
  return (
    <span className="relative inline-flex shrink-0 items-center">
      {Icon ? (
        <Icon
          className={`pointer-events-none absolute left-3 h-4 w-4 ${active ? 'text-sun' : 'text-hill'}`}
          strokeWidth={2.25}
          aria-hidden
        />
      ) : null}
      <select
        aria-label={label}
        value={value}
        onChange={(event) => onChange(event.target.value)}
        className={`h-10 max-w-[13rem] cursor-pointer appearance-none truncate rounded-xl border pr-8 text-sm font-bold transition focus:border-ink focus:outline-none [&>option]:bg-white [&>option]:text-foreground ${
          Icon ? 'pl-9' : 'pl-3'
        } ${active ? 'border-ink bg-ink text-white' : 'border-border bg-card text-foreground/80 hover:border-ink/40'}`}
      >
        {children}
      </select>
      <ChevronDown
        className={`pointer-events-none absolute right-2.5 h-4 w-4 ${active ? 'text-white/70' : 'text-foreground/50'}`}
        strokeWidth={2.5}
        aria-hidden
      />
    </span>
  );
}
