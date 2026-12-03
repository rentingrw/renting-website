'use client';

import { ChevronLeft, ChevronRight } from 'lucide-react';
import Link from 'next/link';
import { useState, type MouseEvent } from 'react';

import { MediaImage } from '@/components/web/media-image';

const MAX_PHOTOS = 6;

type PhotoScrubberProps = {
  photos: string[];
  alt: string;
  sizes: string;
  /** Where a click on the picture goes. The link covers the picture and sits under the arrows. */
  href?: string;
  /** Labels for the previous / next buttons (screen readers). */
  previousLabel: string;
  nextLabel: string;
  className?: string;
  imageClassName?: string;
  /** `contain` shows the full photo; `cover` fills the frame (may clip edges). */
  objectFit?: 'cover' | 'contain';
};

/**
 * Listing photos without leaving the card: move the mouse across the picture to
 * flip through them, or use the arrows on touch screens. Only the cover loads
 * until the visitor shows interest.
 */
export function PhotoScrubber({
  photos,
  alt,
  sizes,
  href,
  previousLabel,
  nextLabel,
  className = '',
  imageClassName = '',
  objectFit = 'contain',
}: PhotoScrubberProps) {
  const fitClass = objectFit === 'cover' ? 'object-cover' : 'object-contain';
  const list = photos.slice(0, MAX_PHOTOS);
  const count = list.length;
  const [index, setIndex] = useState(0);
  const [armed, setArmed] = useState(false);
  const active = Math.min(index, count - 1);

  function handleMove(event: MouseEvent<HTMLDivElement>) {
    if (count < 2) return;
    const rect = event.currentTarget.getBoundingClientRect();
    if (rect.width === 0) return;
    const ratio = (event.clientX - rect.left) / rect.width;
    setIndex(Math.max(0, Math.min(count - 1, Math.floor(ratio * count))));
  }

  function step(delta: number) {
    setArmed(true);
    setIndex((current) => (Math.min(current, count - 1) + delta + count) % count);
  }

  return (
    <div
      className={`relative overflow-hidden bg-[#0f1413] ${className}`}
      onMouseEnter={() => setArmed(true)}
      onMouseMove={handleMove}
      onMouseLeave={() => setIndex(0)}
    >
      {list.map((src, i) =>
        i === 0 || armed ? (
          <div
            key={src + i}
            className={`absolute inset-0 transition-opacity duration-200 ${i === active ? 'opacity-100' : 'opacity-0'}`}
            aria-hidden={i !== active}
          >
            <MediaImage
              src={src}
              alt={i === 0 ? alt : ''}
              fill
              sizes={sizes}
              showShimmer={i === 0}
              className={`${fitClass} ${imageClassName}`}
            />
          </div>
        ) : null,
      )}

      {count > 1 ? (
        <>
          <div className="pointer-events-none absolute inset-x-3 top-2.5 z-10 flex gap-1" aria-hidden>
            {list.map((src, i) => (
              <span
                key={src + i}
                className={`h-[3px] flex-1 rounded-full shadow-[0_0_2px_rgba(0,0,0,0.35)] transition-colors ${
                  i === active ? 'bg-white' : 'bg-white/45'
                }`}
              />
            ))}
          </div>
          <span className="pointer-events-none absolute bottom-2.5 right-2.5 z-10 rounded-full bg-black/55 px-2 py-0.5 text-[10px] font-bold tabular-nums text-white backdrop-blur-sm">
            {active + 1}/{count}
          </span>
        </>
      ) : null}

      {href ? <Link href={href} aria-label={alt} tabIndex={-1} className="absolute inset-0 z-[5]" /> : null}

      {count > 1 ? (
        <PhotoArrows onStep={step} previousLabel={previousLabel} nextLabel={nextLabel} />
      ) : null}
    </div>
  );
}

function PhotoArrows({
  onStep,
  previousLabel,
  nextLabel,
}: {
  onStep: (delta: number) => void;
  previousLabel: string;
  nextLabel: string;
}) {
  const base =
    'absolute top-1/2 z-10 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-white/95 text-ink shadow-[0_4px_14px_rgba(20,34,31,0.2)] transition hover:bg-white [@media(hover:hover)]:opacity-0 [@media(hover:hover)]:group-hover/card:opacity-100 [@media(hover:hover)]:focus-visible:opacity-100';

  return (
    <>
      <button type="button" aria-label={previousLabel} onClick={() => onStep(-1)} className={`${base} left-2`}>
        <ChevronLeft className="h-4 w-4" strokeWidth={2.5} />
      </button>
      <button type="button" aria-label={nextLabel} onClick={() => onStep(1)} className={`${base} right-2`}>
        <ChevronRight className="h-4 w-4" strokeWidth={2.5} />
      </button>
    </>
  );
}
