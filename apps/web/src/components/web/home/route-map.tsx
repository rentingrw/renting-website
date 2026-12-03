'use client';

import { ArrowRight, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import type { BoardCounts } from '@/lib/home-board';
import { RWANDA_MAJOR_CITIES, type RwandaMajorCity } from '@/lib/rwanda-cities';

type RouteMapProps = {
  locale: string;
  cityCounts: Map<string, BoardCounts>;
};

type MapNode = {
  x: number;
  y: number;
  /** Label offset from the dot and how the text is anchored, chosen so labels stay clear of the roads. */
  lx: number;
  ly: number;
  anchor: 'start' | 'middle' | 'end';
};

const MAP_WIDTH = 726;
const MAP_HEIGHT = 594;

/**
 * Towns placed by their real longitude / latitude (330 units per degree, origin 28.75°E 1.15°S),
 * so the picture reads as Rwanda: Lake Kivu on the left, Kigali in the middle, Akagera side on the right.
 */
const NODES: Record<RwandaMajorCity, MapNode> = {
  Kigali: { x: 432, y: 264, lx: 14, ly: -12, anchor: 'start' },
  Musanze: { x: 290, y: 116, lx: 0, ly: -14, anchor: 'middle' },
  Rubavu: { x: 168, y: 175, lx: 0, ly: -14, anchor: 'middle' },
  Rusizi: { x: 50, y: 439, lx: 0, ly: 24, anchor: 'middle' },
  Karongi: { x: 198, y: 300, lx: -11, ly: 4, anchor: 'end' },
  Huye: { x: 327, y: 479, lx: 0, ly: 24, anchor: 'middle' },
  Muhanga: { x: 330, y: 307, lx: -9, ly: 19, anchor: 'end' },
  Nyagatare: { x: 521, y: 50, lx: 11, ly: 4, anchor: 'start' },
  Rwamagana: { x: 554, y: 264, lx: 0, ly: 24, anchor: 'middle' },
  Kayonza: { x: 597, y: 234, lx: 11, ly: 4, anchor: 'start' },
  Bugesera: { x: 442, y: 330, lx: 0, ly: 24, anchor: 'middle' },
  Nyanza: { x: 330, y: 396, lx: 11, ly: 4, anchor: 'start' },
  Gicumbi: { x: 436, y: 142, lx: 11, ly: 4, anchor: 'start' },
  Rulindo: { x: 409, y: 188, lx: -10, ly: 17, anchor: 'end' },
  Nyamagabe: { x: 267, y: 436, lx: 0, ly: -14, anchor: 'middle' },
  Kamonyi: { x: 380, y: 281, lx: -2, ly: -12, anchor: 'end' },
  Ngororero: { x: 290, y: 238, lx: -8, ly: 19, anchor: 'end' },
  Kirehe: { x: 627, y: 370, lx: 11, ly: 4, anchor: 'start' },
  Ngoma: { x: 591, y: 333, lx: -11, ly: 4, anchor: 'end' },
  Burera: { x: 356, y: 106, lx: 11, ly: 4, anchor: 'start' },
};

/** Main roads between the towns, as most trips actually run. */
const ROADS: [RwandaMajorCity, RwandaMajorCity][] = [
  ['Kigali', 'Rulindo'],
  ['Rulindo', 'Musanze'],
  ['Musanze', 'Rubavu'],
  ['Musanze', 'Burera'],
  ['Kigali', 'Gicumbi'],
  ['Kigali', 'Kamonyi'],
  ['Kamonyi', 'Muhanga'],
  ['Muhanga', 'Nyanza'],
  ['Nyanza', 'Huye'],
  ['Huye', 'Nyamagabe'],
  ['Nyamagabe', 'Rusizi'],
  ['Muhanga', 'Ngororero'],
  ['Ngororero', 'Rubavu'],
  ['Muhanga', 'Karongi'],
  ['Karongi', 'Rubavu'],
  ['Karongi', 'Rusizi'],
  ['Kigali', 'Rwamagana'],
  ['Rwamagana', 'Kayonza'],
  ['Kayonza', 'Nyagatare'],
  ['Kayonza', 'Ngoma'],
  ['Ngoma', 'Kirehe'],
  ['Kigali', 'Bugesera'],
];

/** East shore sits just west of the Karongi to Rusizi road, which follows the lake. */
const LAKE_KIVU = '156,184 170,240 176,298 116,364 68,412 40,444 28,450 42,400 74,350 100,290 96,235 110,188';

const EMPTY_COUNTS: BoardCounts = { all: 0, cars: 0, drivers: 0, taxi: 0 };

export function RouteMap({ locale, cityCounts }: RouteMapProps) {
  const t = useTranslations('web');
  const busiest = [...RWANDA_MAJOR_CITIES].sort(
    (a, b) => (cityCounts.get(b)?.all ?? 0) - (cityCounts.get(a)?.all ?? 0),
  )[0];
  const [picked, setPicked] = useState<RwandaMajorCity | null>(null);
  const focus = picked ?? busiest;
  const focusCounts = cityCounts.get(focus) ?? EMPTY_COUNTS;
  const cityHref = (city: string) => `/${locale}/search?location=${encodeURIComponent(city)}`;

  const focusBreakdown = [
    focusCounts.cars > 0 ? t('home.countCars', { count: focusCounts.cars }) : null,
    focusCounts.drivers > 0 ? t('home.countDrivers', { count: focusCounts.drivers }) : null,
    focusCounts.taxi > 0 ? t('home.countTaxis', { count: focusCounts.taxi }) : null,
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <div className="relative overflow-hidden rounded-[2rem] bg-ink text-white">
      <div className="hero-grid pointer-events-none absolute inset-0 opacity-70" aria-hidden />
      <div className="relative grid gap-8 p-6 sm:p-10 lg:grid-cols-[0.72fr_1.28fr] lg:items-center lg:gap-4">
        <div>
          <span className="inline-flex items-center gap-2 rounded-full border border-white/15 bg-white/5 px-3 py-1 text-[11px] font-bold uppercase tracking-[0.18em] text-white/70">
            <span className="h-1.5 w-1.5 rounded-full bg-sun" />
            {t('home.mapEyebrow')}
          </span>
          <h2 className="mt-3 font-display text-2xl font-bold tracking-tight sm:text-[1.7rem]">
            {t('home.mapTitle')}
          </h2>
          <p className="mt-3 max-w-sm text-sm font-medium text-white/65 sm:text-base">{t('home.mapSubtitle')}</p>

          <div className="mt-7 rounded-[1.5rem] border border-white/12 bg-white/[0.06] p-5 backdrop-blur" aria-live="polite">
            <p className="flex items-center gap-2 text-lg font-bold tracking-tight">
              <MapPin className="h-5 w-5 text-sun" strokeWidth={2.5} />
              {focus}
            </p>
            <p className="mt-1.5 text-sm font-medium text-white/70">{focusBreakdown || t('home.mapNoListings')}</p>
            <Link
              href={focusCounts.all > 0 ? cityHref(focus) : `/${locale}/list-your-car`}
              className="group mt-4 inline-flex items-center gap-2 rounded-full bg-sun px-4 py-2.5 text-sm font-bold text-ink transition hover:brightness-105"
            >
              {focusCounts.all > 0 ? t('home.mapSearchCity', { city: focus }) : t('nav.becomeHoster')}
              <ArrowRight className="h-4 w-4 transition-transform group-hover:translate-x-0.5" strokeWidth={2.5} />
            </Link>
          </div>

          {/* On phones the map labels are too small to tap, so every town is also a chip. */}
          <div className="mt-5 flex flex-wrap gap-1.5 md:hidden">
            {RWANDA_MAJOR_CITIES.map((city) => (
              <Link
                key={city}
                href={cityHref(city)}
                className="rounded-full border border-white/15 px-3 py-1.5 text-xs font-semibold text-white/80"
              >
                {city}
              </Link>
            ))}
          </div>
        </div>

        <svg
          viewBox={`0 0 ${MAP_WIDTH} ${MAP_HEIGHT}`}
          className="h-auto w-full select-none"
          role="group"
          aria-label={t('home.mapTitle')}
          onMouseLeave={() => setPicked(null)}
        >
          <polygon
            points={LAKE_KIVU}
            fill="#5fd4c4"
            stroke="#5fd4c4"
            strokeWidth={18}
            strokeLinejoin="round"
            opacity={0.14}
          />
          <text x={132} y={262} className="fill-[#5fd4c4]/60 text-[11px] font-semibold italic" textAnchor="middle" aria-hidden>
            Kivu
          </text>

          {ROADS.map(([from, to]) => {
            const a = NODES[from];
            const b = NODES[to];
            const lit = from === focus || to === focus;
            return (
              <line
                key={`${from}-${to}`}
                x1={a.x}
                y1={a.y}
                x2={b.x}
                y2={b.y}
                className={`transition-[stroke] duration-300 ${lit ? 'stroke-sun' : 'stroke-white/25'}`}
                strokeWidth={lit ? 2.5 : 1.5}
                strokeLinecap="round"
                strokeDasharray={lit ? undefined : '3 6'}
              />
            );
          })}

          {RWANDA_MAJOR_CITIES.map((city) => {
            const node = NODES[city];
            const total = cityCounts.get(city)?.all ?? 0;
            const live = total > 0;
            const active = city === focus;
            const radius = live ? Math.min(7 + total * 0.7, 15) : 4.5;
            return (
              <Link
                key={city}
                href={cityHref(city)}
                aria-label={live ? `${city}, ${total}` : city}
                onMouseEnter={() => setPicked(city)}
                onFocus={() => setPicked(city)}
                className="group/node outline-none"
              >
                <circle cx={node.x} cy={node.y} r={22} fill="transparent" />
                {live ? <circle cx={node.x} cy={node.y} r={radius} className="map-ping fill-sun/50" /> : null}
                <circle
                  cx={node.x}
                  cy={node.y}
                  r={radius}
                  className={`transition-colors duration-200 ${
                    live ? 'fill-sun' : active ? 'fill-white' : 'fill-white/45 group-hover/node:fill-white'
                  }`}
                  stroke={active ? '#fff' : 'transparent'}
                  strokeWidth={active ? 3 : 0}
                />
                <text
                  x={node.x + node.lx + (node.anchor === 'start' && live ? radius - 5 : node.anchor === 'end' && live ? 5 - radius : 0)}
                  y={node.y + node.ly + (node.anchor === 'middle' && live ? (node.ly > 0 ? radius - 5 : 5 - radius) : 0)}
                  textAnchor={node.anchor}
                  className={`map-label transition-colors duration-200 ${
                    live || active
                      ? 'fill-white text-[26px] font-extrabold md:text-[15px]'
                      : 'hidden fill-white/55 text-[12.5px] font-semibold group-hover/node:fill-white md:block'
                  }`}
                >
                  {city}
                </text>
              </Link>
            );
          })}
        </svg>
      </div>
    </div>
  );
}
