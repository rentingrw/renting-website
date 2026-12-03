'use client';

import { ChevronLeft, ChevronRight, MapPin } from 'lucide-react';
import Link from 'next/link';
import { useEffect, useState } from 'react';

import { MediaImage } from '@/components/web/media-image';

export type DeckCard = {
  id: string;
  photo: string;
  title: string;
  subtitle: string | null;
  price: string | null;
  /** Missing for stock pictures shown before listings load. */
  href: string | null;
};

type PhotoDeckProps = {
  cards: DeckCard[];
  perDayLabel: string;
  previousLabel: string;
  nextLabel: string;
};

const AUTO_ADVANCE_MS = 5200;

/** Where a card sits in the pile: 0 is the top card, higher numbers are further back. */
const LAYERS = [
  'z-30 opacity-100 [transform:translate(0,0)_rotate(-2deg)]',
  'z-20 opacity-100 [transform:translate(5%,4%)_rotate(3deg)_scale(0.96)]',
  'z-10 opacity-90 [transform:translate(10%,8%)_rotate(7deg)_scale(0.92)]',
];
const HIDDEN_LAYER = 'z-0 opacity-0 pointer-events-none [transform:translate(12%,10%)_rotate(9deg)_scale(0.9)]';

/** A pile of real listing photos; the top card opens the listing, the arrows shuffle the pile. */
export function PhotoDeck({ cards, perDayLabel, previousLabel, nextLabel }: PhotoDeckProps) {
  const count = cards.length;
  const [top, setTop] = useState(0);
  const [paused, setPaused] = useState(false);
  const cardIds = cards.map((card) => card.id).join('|');

  useEffect(() => {
    setTop(0);
  }, [cardIds]);

  useEffect(() => {
    if (count < 2 || paused) return undefined;
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return undefined;
    const timer = window.setInterval(() => setTop((current) => (current + 1) % count), AUTO_ADVANCE_MS);
    return () => window.clearInterval(timer);
  }, [count, paused]);

  if (count === 0) return null;
  const active = top % count;

  return (
    <div
      className="relative"
      onMouseEnter={() => setPaused(true)}
      onMouseLeave={() => setPaused(false)}
      onFocus={() => setPaused(true)}
      onBlur={() => setPaused(false)}
    >
      <div className="relative aspect-[4/3] w-[88%]">
        {cards.map((card, index) => {
          const depth = (index - active + count) % count;
          const isTop = depth === 0;
          const body = (
            <>
              <MediaImage
                src={card.photo}
                alt={isTop ? card.title : ''}
                fill
                sizes="(max-width: 1024px) 85vw, 520px"
                className="object-cover"
                priority={index === 0}
              />
              <div className="absolute inset-x-0 bottom-0 bg-gradient-to-t from-black/70 via-black/20 to-transparent p-3.5 pt-12 sm:p-4 sm:pt-14">
                <div className="flex items-end justify-between gap-3">
                  <div className="min-w-0 text-white">
                    <p className="truncate text-base font-bold tracking-tight sm:text-lg">{card.title}</p>
                    {card.subtitle ? (
                      <p className="mt-0.5 flex items-center gap-1 truncate text-xs font-medium text-white/80">
                        <MapPin className="h-3 w-3 shrink-0" aria-hidden />
                        <span className="truncate">{card.subtitle}</span>
                      </p>
                    ) : null}
                  </div>
                  {card.price ? (
                    <span className="shrink-0 rounded-full bg-white px-2.5 py-1 text-[13px] font-bold tabular-nums text-ink">
                      {card.price}
                      <span className="text-xs font-semibold text-muted-foreground">{perDayLabel}</span>
                    </span>
                  ) : null}
                </div>
              </div>
            </>
          );
          const shell = `absolute inset-0 block overflow-hidden rounded-[1.4rem] border-4 border-white bg-muted shadow-[0_24px_48px_-24px_rgba(20,34,31,0.5)] transition-[transform,opacity] duration-500 ease-out ${
            LAYERS[depth] ?? HIDDEN_LAYER
          }`;

          return isTop && card.href ? (
            <Link key={card.id} href={card.href} className={shell}>
              {body}
            </Link>
          ) : (
            <div key={card.id} className={shell} aria-hidden={!isTop}>
              {body}
            </div>
          );
        })}
      </div>

      {count > 1 ? (
        <div className="relative z-40 mt-7 flex items-center gap-2.5 sm:mt-9">
          <button
            type="button"
            aria-label={previousLabel}
            onClick={() => setTop((current) => (current - 1 + count) % count)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-card text-ink transition hover:border-ink hover:bg-ink hover:text-white"
          >
            <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
          </button>
          <button
            type="button"
            aria-label={nextLabel}
            onClick={() => setTop((current) => (current + 1) % count)}
            className="flex h-9 w-9 items-center justify-center rounded-full border border-ink/15 bg-card text-ink transition hover:border-ink hover:bg-ink hover:text-white"
          >
            <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
          </button>
          <div className="flex items-center gap-1.5" aria-hidden>
            {cards.map((card, index) => (
              <span
                key={card.id}
                className={`h-1.5 rounded-full transition-all duration-300 ${
                  index === active ? 'w-7 bg-ink' : 'w-1.5 bg-ink/20'
                }`}
              />
            ))}
          </div>
          <span className="ml-auto text-xs font-bold tabular-nums text-muted-foreground">
            {active + 1} / {count}
          </span>
        </div>
      ) : null}
    </div>
  );
}
