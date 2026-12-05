'use client';

import { ArrowDown, ArrowRight, Car, CarTaxiFront, Check, ChevronDown, Sparkles, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useEffect, useRef, useState, type ReactNode } from 'react';

import { AddressInput } from '@/components/web/address-input';
import { DateField } from '@/components/web/date-field';
import type { BoardCounts, BoardKind } from '@/lib/home-board';
import { RWANDA_MAJOR_CITIES } from '@/lib/rwanda-cities';

export type SentenceWhen = 'any' | 'today' | 'weekend' | 'week' | 'custom';
export type SentencePlace = { address: string; latitude: number; longitude: number };

type Slot = 'kind' | 'place' | 'when';

type SentenceSearchProps = {
  locale: string;
  kind: BoardKind;
  onKindChange: (kind: BoardKind) => void;
  city: string | null;
  place: SentencePlace | null;
  onCityChange: (city: string | null) => void;
  onPlaceSelected: (place: SentencePlace) => void;
  when: SentenceWhen;
  from: string;
  to: string;
  onWhenChange: (when: Exclude<SentenceWhen, 'custom'>) => void;
  onDatesChange: (from: string, to: string) => void;
  /** Listings per kind for the chosen place. */
  counts: BoardCounts;
  /** Listings per city across the whole marketplace. */
  cityCounts: Map<string, BoardCounts>;
  countsReady: boolean;
  searchHref: string;
  onBrowse: () => void;
};

const KIND_ICONS: Record<BoardKind, typeof Car> = {
  all: Sparkles,
  cars: Car,
  drivers: UserRound,
  taxi: CarTaxiFront,
};

const KIND_ORDER: BoardKind[] = ['all', 'cars', 'drivers', 'taxi'];
const WHEN_PRESETS: Exclude<SentenceWhen, 'custom'>[] = ['any', 'today', 'weekend', 'week'];

function shortDate(value: string, locale: string): string {
  const date = new Date(`${value}T00:00:00`);
  if (Number.isNaN(date.getTime())) return value;
  return new Intl.DateTimeFormat(locale, { day: 'numeric', month: 'short' }).format(date);
}

/** First part of a geocoded address, short enough to sit inside the headline. */
function shortPlace(address: string): string {
  const first = address.split(',')[0]?.trim() || address.trim();
  return first.length > 20 ? `${first.slice(0, 19)}…` : first;
}

export function SentenceSearch({
  locale,
  kind,
  onKindChange,
  city,
  place,
  onCityChange,
  onPlaceSelected,
  when,
  from,
  to,
  onWhenChange,
  onDatesChange,
  counts,
  cityCounts,
  countsReady,
  searchHref,
  onBrowse,
}: SentenceSearchProps) {
  const t = useTranslations('web');
  const [open, setOpen] = useState<Slot | null>(null);
  const [addressDraft, setAddressDraft] = useState('');
  const rootRef = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return undefined;
    function handlePointer(event: MouseEvent) {
      const target = event.target as HTMLElement;
      if (rootRef.current?.contains(target)) return;
      // Address suggestions render in a portal on <body>; picking one is not an outside click.
      if (target.closest?.('[role="listbox"]')) return;
      // The native date picker is outside the page. Keep the panel open while a date field is focused.
      const active = document.activeElement;
      if (
        active instanceof HTMLInputElement &&
        (active.type === 'date' || active.type === 'time' || active.type === 'datetime-local') &&
        rootRef.current?.contains(active)
      ) {
        return;
      }
      setOpen(null);
    }
    function handleKey(event: KeyboardEvent) {
      if (event.key === 'Escape') setOpen(null);
    }
    document.addEventListener('mousedown', handlePointer);
    document.addEventListener('keydown', handleKey);
    return () => {
      document.removeEventListener('mousedown', handlePointer);
      document.removeEventListener('keydown', handleKey);
    };
  }, [open]);

  const kindLabels: Record<BoardKind, string> = {
    all: t('home.sentenceKindAll'),
    cars: t('home.sentenceKindCar'),
    drivers: t('home.sentenceKindDriver'),
    taxi: t('home.sentenceKindTaxi'),
  };
  const kindMenuLabels: Record<BoardKind, string> = {
    all: t('tabs.all'),
    cars: t('tabs.cars'),
    drivers: t('tabs.drivers'),
    taxi: t('tabs.taxi'),
  };

  const placeLabel = place
    ? t('home.sentenceNear', { place: shortPlace(place.address) })
    : city
      ? t('home.sentenceInCity', { city })
      : t('home.sentenceAnywhere');

  const whenLabels: Record<Exclude<SentenceWhen, 'custom'>, string> = {
    any: t('home.sentenceWhenAny'),
    today: t('home.sentenceWhenToday'),
    weekend: t('home.sentenceWhenWeekend'),
    week: t('home.sentenceWhenWeek'),
  };
  const whenLabel =
    when === 'custom'
      ? from && to
        ? `${shortDate(from, locale)} – ${shortDate(to, locale)}`
        : from
          ? t('home.sentenceWhenFrom', { date: shortDate(from, locale) })
          : whenLabels.any
      : whenLabels[when];

  // Cities that have listings come first, so the useful choices are on top.
  const cities = [...RWANDA_MAJOR_CITIES].sort(
    (a, b) => (cityCounts.get(b)?.all ?? 0) - (cityCounts.get(a)?.all ?? 0),
  );

  // The count is "listed here", so only promise it when no dates or exact address narrow it further.
  const showCount = countsReady && when === 'any' && !place;
  const matchCount = counts[kind];
  const breakdown = [
    counts.cars > 0 ? t('home.countCars', { count: counts.cars }) : null,
    counts.drivers > 0 ? t('home.countDrivers', { count: counts.drivers }) : null,
    counts.taxi > 0 ? t('home.countTaxis', { count: counts.taxi }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  function toggle(slot: Slot) {
    setOpen((current) => (current === slot ? null : slot));
  }

  return (
    <div>
      {/* The picker hangs directly under the headline, over the buttons below it. */}
      <div ref={rootRef} className="relative">
        <h1 className="home-sentence font-display text-ink">
          {t('home.sentenceLead')}{' '}
          <Token tone="sun" open={open === 'kind'} onClick={() => toggle('kind')}>
            {kindLabels[kind]}
          </Token>{' '}
          <Token tone="hill" open={open === 'place'} onClick={() => toggle('place')}>
            {placeLabel}
          </Token>{' '}
          <Token tone="plain" open={open === 'when'} onClick={() => toggle('when')}>
            {whenLabel}
          </Token>
          <span className="text-sun">.</span>
        </h1>
        <p className="mt-3 text-sm font-semibold text-muted-foreground">{t('home.sentenceHint')}</p>

        {open ? (
          <div
            role="dialog"
            aria-label={t(`home.sentenceSlot.${open}`)}
            className="pop-in absolute left-0 top-full z-40 mt-3 w-full max-w-md rounded-[1.5rem] border border-border bg-card p-3 text-foreground shadow-[0_30px_70px_-20px_rgba(20,34,31,0.35)]"
          >
            <p className="px-2 pb-2 pt-1 text-[11px] font-bold uppercase tracking-[0.16em] text-muted-foreground">
              {t(`home.sentenceSlot.${open}`)}
            </p>

            {open === 'kind' ? (
              <ul className="grid gap-1">
                {KIND_ORDER.map((id) => {
                  const Icon = KIND_ICONS[id];
                  const active = kind === id;
                  return (
                    <li key={id}>
                      <button
                        type="button"
                        onClick={() => {
                          onKindChange(id);
                          setOpen(null);
                        }}
                        className={`flex w-full items-center gap-3 rounded-2xl px-3 py-2.5 text-left transition ${
                          active ? 'bg-ink text-white' : 'hover:bg-secondary'
                        }`}
                      >
                        <span
                          className={`flex h-10 w-10 shrink-0 items-center justify-center rounded-xl ${
                            active ? 'bg-white/15 text-sun' : 'bg-secondary text-ink'
                          }`}
                        >
                          <Icon className="h-5 w-5" strokeWidth={2.25} />
                        </span>
                        <span className="min-w-0 flex-1 text-[15px] font-bold">{kindMenuLabels[id]}</span>
                        {countsReady ? (
                          <span className={`text-sm font-bold tabular-nums ${active ? 'text-white/70' : 'text-muted-foreground'}`}>
                            {counts[id]}
                          </span>
                        ) : null}
                        {active ? <Check className="h-4 w-4 text-sun" strokeWidth={3} /> : null}
                      </button>
                    </li>
                  );
                })}
              </ul>
            ) : null}

            {open === 'place' ? (
              <div>
                <AddressInput
                  value={addressDraft}
                  onChange={setAddressDraft}
                  onPlaceSelected={(selected) => {
                    onPlaceSelected(selected);
                    setAddressDraft('');
                    setOpen(null);
                  }}
                  placeholder={t('home.sentenceAddressPlaceholder')}
                  className="h-11 w-full rounded-xl border border-border bg-secondary/60 px-3.5 text-sm font-semibold text-foreground placeholder:font-medium placeholder:text-muted-foreground focus:border-ink focus:outline-none"
                  showLocateMe
                />
                <div className="mt-3 flex max-h-64 flex-wrap gap-1.5 overflow-y-auto pr-1">
                  <CityChip
                    active={!city && !place}
                    onClick={() => {
                      onCityChange(null);
                      setOpen(null);
                    }}
                  >
                    {t('home.allRwanda')}
                  </CityChip>
                  {cities.map((name) => {
                    const total = cityCounts.get(name)?.all ?? 0;
                    return (
                      <CityChip
                        key={name}
                        active={!place && city === name}
                        count={total}
                        onClick={() => {
                          onCityChange(name);
                          setOpen(null);
                        }}
                      >
                        {name}
                      </CityChip>
                    );
                  })}
                </div>
              </div>
            ) : null}

            {open === 'when' ? (
              <div>
                <div className="grid grid-cols-2 gap-1.5">
                  {WHEN_PRESETS.map((id) => (
                    <button
                      key={id}
                      type="button"
                      onClick={() => {
                        onWhenChange(id);
                        setOpen(null);
                      }}
                      className={`rounded-2xl px-3 py-3 text-left text-sm font-bold transition ${
                        when === id ? 'bg-ink text-white' : 'bg-secondary/70 hover:bg-secondary'
                      }`}
                    >
                      {t(`home.whenOption.${id}`)}
                    </button>
                  ))}
                </div>
                <div className="mt-3 grid grid-cols-2 gap-2 border-t border-border pt-3">
                  <label className="block">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t('home.pickupDate')}
                    </span>
                    <DateField
                      value={from}
                      max={to || undefined}
                      onChange={(event) => {
                        const nextFrom = event.target.value;
                        const nextTo = nextFrom && to && to < nextFrom ? nextFrom : to;
                        onDatesChange(nextFrom, nextTo);
                      }}
                      className="mt-1 h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm font-semibold text-foreground focus:border-ink focus:outline-none"
                    />
                  </label>
                  <label className="block">
                    <span className="text-[11px] font-bold uppercase tracking-[0.14em] text-muted-foreground">
                      {t('home.returnDate')}
                    </span>
                    <DateField
                      value={to}
                      min={from || undefined}
                      onChange={(event) => {
                        const nextTo = event.target.value;
                        const nextFrom = nextTo && from && from > nextTo ? nextTo : from;
                        onDatesChange(nextFrom, nextTo);
                      }}
                      className="mt-1 h-11 w-full min-w-0 rounded-xl border border-border bg-card px-3 text-sm font-semibold text-foreground focus:border-ink focus:outline-none"
                    />
                  </label>
                </div>
              </div>
            ) : null}
          </div>
        ) : null}
      </div>

      <div className="mt-6 flex flex-wrap items-center gap-x-5 gap-y-3">
        <Link
          href={searchHref}
          className="group inline-flex items-center gap-2 rounded-full bg-ink py-2.5 pl-5 pr-3 text-sm font-bold text-white shadow-[0_14px_30px_-10px_rgba(20,34,31,0.55)] transition hover:bg-brand-bright"
        >
          {showCount ? t('home.sentenceCta', { count: matchCount }) : t('home.search')}
          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-sun text-ink transition-transform group-hover:translate-x-0.5">
            <ArrowRight className="h-4 w-4" strokeWidth={2.75} />
          </span>
        </Link>
        <button
          type="button"
          onClick={onBrowse}
          className="group inline-flex items-center gap-1.5 text-sm font-bold text-ink underline decoration-ink/25 decoration-2 underline-offset-4 transition hover:decoration-sun"
        >
          {t('home.browseBelow')}
          <ArrowDown className="h-4 w-4 transition-transform group-hover:translate-y-0.5" strokeWidth={2.5} />
        </button>
      </div>

      <p className="mt-3 min-h-5 text-[13px] text-muted-foreground" aria-live="polite">
        {countsReady ? (breakdown ? t('home.sentenceBreakdown', { list: breakdown }) : t('home.sentenceNothingHere')) : null}
      </p>
    </div>
  );
}

function Token({
  tone,
  open,
  onClick,
  children,
}: {
  tone: 'sun' | 'hill' | 'plain';
  open: boolean;
  onClick: () => void;
  children: string;
}) {
  const lastSpace = children.lastIndexOf(' ');
  const head = lastSpace >= 0 ? children.slice(0, lastSpace + 1) : '';
  const tail = lastSpace >= 0 ? children.slice(lastSpace + 1) : children;
  // A span rather than a <button>: buttons cannot break across lines, and long choices must wrap with the headline.
  return (
    <span
      role="button"
      tabIndex={0}
      aria-haspopup="dialog"
      aria-expanded={open}
      onClick={onClick}
      onKeyDown={(event) => {
        if (event.key === 'Enter' || event.key === ' ') {
          event.preventDefault();
          onClick();
        }
      }}
      className={`sentence-token sentence-token-${tone} ${open ? 'sentence-token-open' : ''}`}
    >
      {head}
      {/* Keep the caret glued to the last word so it never wraps onto a line of its own. */}
      <span className="whitespace-nowrap">
        {tail}
        <ChevronDown className={`sentence-token-caret ${open ? 'rotate-180' : ''}`} strokeWidth={3} aria-hidden />
      </span>
    </span>
  );
}

function CityChip({
  active,
  count = 0,
  onClick,
  children,
}: {
  active: boolean;
  count?: number;
  onClick: () => void;
  children: ReactNode;
}) {
  return (
    <button
      type="button"
      onClick={onClick}
      className={`inline-flex items-center gap-1.5 rounded-full border px-3 py-1.5 text-sm font-semibold transition ${
        active
          ? 'border-ink bg-ink text-white'
          : count > 0
            ? 'border-border bg-card text-foreground hover:border-ink'
            : 'border-transparent bg-secondary/60 text-muted-foreground hover:text-foreground'
      }`}
    >
      {children}
      {count > 0 ? (
        <span
          className={`rounded-full px-1.5 text-[11px] font-bold tabular-nums ${
            active ? 'bg-white/20 text-white' : 'bg-hill/15 text-hill'
          }`}
        >
          {count}
        </span>
      ) : null}
    </button>
  );
}
