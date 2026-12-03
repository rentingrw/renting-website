'use client';

import { AppHeader } from '@/components/web/app-header';
import { useFavoriteIds } from '@/components/web/favorite-button';
import { HomeComplaintSection } from '@/components/web/home-complaint-section';
import { EarnPaths } from '@/components/web/home/earn-paths';
import { LiveBoard } from '@/components/web/home/live-board';
import { PhotoDeck, type DeckCard } from '@/components/web/home/photo-deck';
import { PlanShortcuts } from '@/components/web/home/plan-shortcuts';
import { RouteMap } from '@/components/web/home/route-map';
import { SentenceSearch, type SentencePlace, type SentenceWhen } from '@/components/web/home/sentence-search';
import { InitialsAvatar } from '@/components/web/initials-avatar';
import { JobOpeningMeta } from '@/components/web/job-opening-meta';
import { SiteFooter } from '@/components/web/site-footer';
import { isSupportedLocale, routing, type SupportedLocale } from '@/i18n/routing';
import {
  listPublicJobs,
  searchMarketplace,
  type PublicJobOpening,
  type SearchCar,
  type SearchDriver,
  type SearchTaxi,
} from '@/lib/api';
import { formatSearchCarDailyPrice } from '@/lib/car-listing-price';
import {
  buildBoardItems,
  cityFromText,
  countBoardCities,
  countBoardKinds,
  filterBoardItems,
  type BoardKind,
} from '@/lib/home-board';
import { stockImages } from '@/lib/stock-images';
import { ArrowRight, ArrowUpRight, Briefcase, Zap } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useMemo, useState } from 'react';

type HomePageProps = {
  params: Promise<{ locale: string }>;
};

/** The search API caps `limit` at 100. */
const HOME_LISTING_LIMIT = 100;
const DECK_MIN_CARDS = 3;
const DECK_MAX_CARDS = 6;

const SEARCH_TYPE_FOR_KIND: Record<BoardKind, string | null> = {
  all: null,
  cars: 'cars',
  drivers: 'drivers',
  taxi: 'taxis',
};

function toDateInput(date: Date): string {
  const y = date.getFullYear();
  const m = String(date.getMonth() + 1).padStart(2, '0');
  const d = String(date.getDate()).padStart(2, '0');
  return `${y}-${m}-${d}`;
}

function presetRange(preset: 'today' | 'weekend' | 'week'): { from: string; to: string } {
  const start = new Date();
  const end = new Date(start);
  if (preset === 'today') {
    end.setDate(start.getDate() + 1);
  } else if (preset === 'weekend') {
    const day = start.getDay();
    if (day !== 6 && day !== 0) start.setDate(start.getDate() + (6 - day));
    end.setTime(start.getTime());
    end.setDate(start.getDate() + (start.getDay() === 6 ? 1 : 0));
  } else {
    end.setDate(start.getDate() + 7);
  }
  return { from: toDateInput(start), to: toDateInput(end) };
}

/** One card per car first; if that leaves the pile thin, add those cars' other photos. */
function buildDeck(cars: SearchCar[], locale: string): DeckCard[] {
  const withPhotos = cars.filter((car) => (car.photos?.length ?? 0) > 0);
  const card = (car: SearchCar, photoIndex: number): DeckCard => ({
    id: `${car.id}-${photoIndex}`,
    photo: car.photos[photoIndex],
    title: `${car.brand} ${car.model}`.trim() || car.title,
    subtitle: car.locationText,
    price: formatSearchCarDailyPrice(car),
    href: `/${locale}/cars/${car.id}`,
  });

  const deck = withPhotos.slice(0, DECK_MAX_CARDS).map((car) => card(car, 0));
  for (let photoIndex = 1; deck.length < DECK_MIN_CARDS && photoIndex < 4; photoIndex += 1) {
    for (const car of withPhotos) {
      if (deck.length >= DECK_MIN_CARDS) break;
      if (car.photos[photoIndex]) deck.push(card(car, photoIndex));
    }
  }
  return deck;
}

export default function HomePage({ params }: HomePageProps) {
  const t = useTranslations('web');
  const [locale, setLocale] = useState<SupportedLocale>(routing.defaultLocale);

  // One set of choices drives the headline search, the board and the links out to full search.
  const [kind, setKind] = useState<BoardKind>('all');
  const [city, setCity] = useState<string | null>(null);
  const [place, setPlace] = useState<SentencePlace | null>(null);
  const [when, setWhen] = useState<SentenceWhen>('any');
  const [from, setFrom] = useState('');
  const [to, setTo] = useState('');

  const [cars, setCars] = useState<SearchCar[]>([]);
  const [drivers, setDrivers] = useState<SearchDriver[]>([]);
  const [taxis, setTaxis] = useState<SearchTaxi[]>([]);
  const [listingsLoading, setListingsLoading] = useState(true);
  const [careerJobs, setCareerJobs] = useState<PublicJobOpening[]>([]);
  const carFavorites = useFavoriteIds('car');
  const driverFavorites = useFavoriteIds('driver');

  useEffect(() => {
    let cancelled = false;
    async function resolveParams() {
      const routeParams = await params;
      if (!cancelled && isSupportedLocale(routeParams.locale)) setLocale(routeParams.locale);
    }
    resolveParams();
    return () => {
      cancelled = true;
    };
  }, [params]);

  useEffect(() => {
    let cancelled = false;
    async function loadListings() {
      try {
        const [carsResult, driversResult, taxisResult] = await Promise.allSettled([
          searchMarketplace({ type: 'cars', limit: HOME_LISTING_LIMIT }),
          searchMarketplace({ type: 'drivers', limit: HOME_LISTING_LIMIT }),
          searchMarketplace({ type: 'taxis', limit: HOME_LISTING_LIMIT }),
        ]);
        if (cancelled) return;
        setCars(carsResult.status === 'fulfilled' ? carsResult.value.cars : []);
        setDrivers(driversResult.status === 'fulfilled' ? driversResult.value.drivers : []);
        setTaxis(taxisResult.status === 'fulfilled' ? (taxisResult.value.taxis ?? []) : []);
      } finally {
        if (!cancelled) setListingsLoading(false);
      }
    }
    void loadListings();
    return () => {
      cancelled = true;
    };
  }, []);

  useEffect(() => {
    let cancelled = false;
    async function loadCareers() {
      try {
        const jobs = await listPublicJobs();
        if (!cancelled) setCareerJobs(jobs.slice(0, 4));
      } catch {
        if (!cancelled) setCareerJobs([]);
      }
    }
    void loadCareers();
    return () => {
      cancelled = true;
    };
  }, []);

  const boardItems = useMemo(() => buildBoardItems(cars, drivers, taxis), [cars, drivers, taxis]);
  const cityCounts = useMemo(() => countBoardCities(boardItems), [boardItems]);
  const placeCounts = useMemo(
    () => countBoardKinds(filterBoardItems(boardItems, { kind: 'all', city, availableOnly: false })),
    [boardItems, city],
  );
  const deck = useMemo(() => buildDeck(cars, locale), [cars, locale]);

  const searchHref = useMemo(() => {
    const query = new URLSearchParams();
    const type = SEARCH_TYPE_FOR_KIND[kind];
    if (type) query.set('type', type);
    const location = place?.address ?? city;
    if (location) query.set('location', location);
    if (place) {
      query.set('latitude', String(place.latitude));
      query.set('longitude', String(place.longitude));
    }
    if (from) query.set('from', from);
    if (to) query.set('to', to);
    const qs = query.toString();
    return `/${locale}/search${qs ? `?${qs}` : ''}`;
  }, [city, from, kind, locale, place, to]);

  function chooseCity(next: string | null) {
    setCity(next);
    setPlace(null);
  }

  function choosePlace(next: SentencePlace) {
    setPlace(next);
    // The board filters by city, so keep it in step with the address when the address names one.
    setCity(cityFromText(next.address));
  }

  function chooseWhen(next: Exclude<SentenceWhen, 'custom'>) {
    setWhen(next);
    if (next === 'any') {
      setFrom('');
      setTo('');
      return;
    }
    const range = presetRange(next);
    setFrom(range.from);
    setTo(range.to);
  }

  function chooseDates(nextFrom: string, nextTo: string) {
    setFrom(nextFrom);
    setTo(nextTo);
    setWhen(nextFrom || nextTo ? 'custom' : 'any');
  }

  function scrollToBoard() {
    document.getElementById('board')?.scrollIntoView({ behavior: 'smooth', block: 'start' });
  }

  const deckDrivers = drivers.slice(0, 3);
  const fallbackDeck: DeckCard[] = [
    { id: 'stock-hero', photo: stockImages.heroCar, title: t('nav.cars'), subtitle: null, price: null, href: `/${locale}/cars` },
  ];

  return (
    <main className="min-h-screen overflow-x-clip bg-background text-foreground">
      <AppHeader locale={locale} variant="default" />

      {/* ───────── Hero: the headline is the search ───────── */}
      <section className="relative isolate">
        <div className="pointer-events-none absolute inset-0 -z-10 overflow-hidden" aria-hidden>
          <div className="topo-lines absolute inset-0" />
          <div className="absolute -right-32 -top-40 h-[30rem] w-[30rem] rounded-full bg-sun/20 blur-3xl" />
          <div className="absolute -left-40 bottom-0 h-[24rem] w-[24rem] rounded-full bg-hill/15 blur-3xl" />
        </div>

        <div className="mx-auto grid w-full max-w-7xl gap-10 px-4 pb-6 pt-8 sm:px-6 sm:pt-12 lg:grid-cols-[1.15fr_0.85fr] lg:items-center lg:gap-16 lg:pb-8 lg:pt-14">
          <div className="relative z-20 min-w-0">
            <span className="inline-flex items-center gap-2 rounded-full border border-ink/10 bg-card px-3 py-1 text-xs font-bold text-ink shadow-soft-sm">
              <span className="relative flex h-2 w-2">
                <span className="absolute inline-flex h-full w-full animate-ping rounded-full bg-emerald-400 opacity-75" />
                <span className="relative inline-flex h-2 w-2 rounded-full bg-emerald-500" />
              </span>
              {t('home.liveNow')}
              <span className="text-foreground/30">·</span>
              <span className="font-semibold text-muted-foreground">{t('home.heroKicker')}</span>
            </span>

            <div className="mt-5">
              <SentenceSearch
                locale={locale}
                kind={kind}
                onKindChange={setKind}
                city={city}
                place={place}
                onCityChange={chooseCity}
                onPlaceSelected={choosePlace}
                when={when}
                from={from}
                to={to}
                onWhenChange={chooseWhen}
                onDatesChange={chooseDates}
                counts={placeCounts}
                cityCounts={cityCounts}
                countsReady={!listingsLoading}
                searchHref={searchHref}
                onBrowse={scrollToBoard}
              />
            </div>
          </div>

          <div className="relative z-10 mx-auto w-full max-w-md lg:max-w-none">
            {listingsLoading ? (
              <div className="relative aspect-[4/3] w-[88%] overflow-hidden rounded-[1.75rem] border-[5px] border-white bg-muted shadow-card [transform:rotate(-2deg)]">
                <span className="media-shimmer absolute inset-0" />
              </div>
            ) : (
              <PhotoDeck
                cards={deck.length > 0 ? deck : fallbackDeck}
                perDayLabel={t('listing.perDay')}
                previousLabel={t('listing.previousPhoto')}
                nextLabel={t('listing.nextPhoto')}
              />
            )}

            <span className="absolute -left-1 -top-3 z-40 inline-flex -rotate-6 items-center gap-1.5 rounded-xl bg-sun px-3 py-1.5 text-xs font-bold text-ink shadow-[0_12px_24px_-8px_rgba(212,160,23,0.7)] sm:-left-4">
              <Zap className="h-4 w-4" strokeWidth={2.5} />
              {t('home.showcaseInstant')}
            </span>

            {deckDrivers.length > 0 ? (
              <Link
                href={`/${locale}/drivers`}
                className="group relative z-40 mt-3 inline-flex items-center gap-2 rounded-xl border border-border bg-card py-1.5 pl-2 pr-3 shadow-soft-sm transition hover:-translate-y-0.5 md:absolute md:right-0 md:top-[42%] md:mt-0"
              >
                <span className="flex -space-x-1">
                  {deckDrivers.map((driver) => (
                    <InitialsAvatar
                      key={driver.id}
                      name={driver.fullName}
                      src={driver.profilePhotoUrl}
                      size={32}
                      className="!border-card"
                    />
                  ))}
                </span>
                <span className="text-xs font-bold leading-tight text-ink">
                  {t('home.countDrivers', { count: drivers.length })}
                  <span className="block font-semibold text-emerald-700">{t('listing.available')}</span>
                </span>
              </Link>
            ) : null}
          </div>
        </div>
      </section>

      {/* ───────── Start from a plan ───────── */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-6 sm:px-6 sm:pt-10">
        <PlanShortcuts locale={locale} />
      </section>

      {/* ───────── The board ───────── */}
      <section id="board" className="mx-auto w-full max-w-7xl scroll-mt-20 px-4 pt-14 sm:px-6 sm:pt-20">
        <LiveBoard
          locale={locale}
          items={boardItems}
          loading={listingsLoading}
          kind={kind}
          onKindChange={setKind}
          city={city}
          onCityChange={chooseCity}
          carFavorites={carFavorites}
          driverFavorites={driverFavorites}
          mapHref={searchHref}
        />
      </section>

      {/* ───────── Route map ───────── */}
      <section className="mx-auto w-full max-w-7xl px-4 pt-16 sm:px-6 sm:pt-24">
        <RouteMap locale={locale} cityCounts={cityCounts} />
      </section>

      {careerJobs.length > 0 ? (
        <section className="mx-auto w-full max-w-7xl px-4 pt-16 sm:px-6 sm:pt-24">
          <div className="flex items-end justify-between gap-4">
            <h2 className="font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.7rem]">
              {t('home.careersOpenRoles')}
            </h2>
            <Link
              href={`/${locale}/careers`}
              className="group inline-flex shrink-0 items-center gap-1.5 rounded-full border border-border bg-card px-4 py-2 text-sm font-bold text-ink transition hover:border-ink hover:bg-ink hover:text-white"
            >
              {t('home.viewCareers')}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" />
            </Link>
          </div>
          <div className="mt-6 divide-y divide-border overflow-hidden rounded-[1.5rem] border border-border bg-card">
            {careerJobs.map((job) => (
              <Link
                key={job.id}
                href={`/${locale}/careers`}
                className="group flex flex-col gap-2 px-4 py-4 transition hover:bg-secondary/50 sm:flex-row sm:items-center sm:justify-between sm:px-6"
              >
                <div className="min-w-0">
                  <div className="flex items-center gap-2">
                    <Briefcase className="h-4 w-4 shrink-0 text-hill" aria-hidden />
                    <p className="truncate font-extrabold text-ink">{job.title}</p>
                  </div>
                  <p className="mt-1 text-xs font-semibold text-muted-foreground">
                    {job.employmentType} · {job.location}
                  </p>
                  <JobOpeningMeta
                    postedAt={job.createdAt}
                    applicationDeadline={job.applicationDeadline}
                    className="mt-1.5"
                  />
                </div>
                <ArrowUpRight className="hidden h-5 w-5 shrink-0 text-foreground/30 transition group-hover:text-ink sm:block" />
              </Link>
            ))}
          </div>
        </section>
      ) : null}

      <EarnPaths locale={locale} />

      <HomeComplaintSection />

      <SiteFooter locale={locale} />
    </main>
  );
}
