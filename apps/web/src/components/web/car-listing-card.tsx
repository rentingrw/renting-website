'use client';

import { ArrowRight, Building2, MapPin, ShieldCheck } from 'lucide-react';
import Link from 'next/link';

import { useTranslations } from 'next-intl';

import { FavoriteButton } from '@/components/web/favorite-button';
import { PhotoScrubber } from '@/components/web/photo-scrubber';
import { ShareMenu } from '@/components/web/share-menu';
import { listingActionChrome } from '@/components/web/listing-action-chrome';
import type { SearchCar } from '@/lib/api';
import { formatSearchCarDailyPrice } from '@/lib/car-listing-price';
import { rateCityLabel } from '@/lib/listing-city';
import type { SupportedLocale } from '@/i18n/routing';
import { stockImages } from '@/lib/stock-images';

const VEHICLE_TYPE_LABELS: Record<string, string> = {
  suv: 'SUV',
  sedan: 'Sedan',
  hatchback: 'Hatchback',
  pickup: 'Pickup',
  van: 'Van',
  truck: 'Truck',
};

const KNOWN_FUELS = ['petrol', 'diesel', 'hybrid', 'electric'] as const;

function fuelLabel(fuelType: string, tFilters: (key: (typeof KNOWN_FUELS)[number]) => string): string {
  const key = KNOWN_FUELS.find((fuel) => fuel === fuelType.trim().toLowerCase());
  return key ? tFilters(key) : fuelType;
}

export type ListingCardSize = 'default' | 'medium';

type CarListingCardProps = {
  car: SearchCar;
  locale: SupportedLocale;
  favorited: boolean;
  onFavoriteChange: (next: boolean) => void;
  /** `medium` — listing pages; `default` — home and marketing grids */
  size?: ListingCardSize;
  /** Show a clear Book now CTA (home featured sections). */
  showBookCta?: boolean;
};

export function CarListingCard({
  car,
  locale,
  favorited,
  onFavoriteChange,
  size = 'default',
  showBookCta = false,
}: CarListingCardProps) {
  const t = useTranslations('web.listing');
  const tFilters = useTranslations('web.filters');
  const href = `/${locale}/cars/${car.id}`;
  const price = formatSearchCarDailyPrice(car);
  const photos =
    car.photos?.length > 0
      ? car.photos
      : [stockImages.cars[car.vehicleType as keyof typeof stockImages.cars] ?? stockImages.carPlaceholder];
  const booked = Boolean(car.isBookedNow) || car.status === 'booked';
  // Draft, pending and hidden listings only reach a card on the owner's own views.
  const listingStatus =
    car.status && car.status !== 'active' && car.status !== 'booked' ? car.status.replace(/_/g, ' ') : null;
  const availabilityLabel = listingStatus ?? (booked ? t('booked') : t('available'));
  const hostLabel = car.isCompanyHost && car.hostDisplayName ? car.hostDisplayName : null;
  const medium = size === 'medium';
  const title = `${car.brand} ${car.model}`.trim() || car.title;
  const rateCity = car.listingCity ? rateCityLabel(car.listingCity) : null;
  const chipTop = photos.length > 1 ? 'top-5' : 'top-3';

  const facts = [
    VEHICLE_TYPE_LABELS[car.vehicleType] ?? car.vehicleType,
    String(car.year),
    t('seatsCount', { count: car.seats }),
    car.transmission === 'Manual'
      ? t('manual')
      : car.transmission === 'Automatic'
        ? t('automatic')
        : car.transmission,
    car.fuelType ? fuelLabel(car.fuelType, tFilters) : null,
  ].filter((fact): fact is string => Boolean(fact));

  return (
    <article
      className="group/card relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft-sm transition duration-300 hover:shadow-card"
    >
      <div className="relative">
        <PhotoScrubber
          photos={photos}
          alt={car.title}
          href={href}
          previousLabel={t('previousPhoto')}
          nextLabel={t('nextPhoto')}
          sizes={
            medium
              ? '(max-width: 640px) 100vw, (max-width: 1280px) 50vw, 33vw'
              : '(max-width: 640px) 80vw, (max-width: 1024px) 50vw, 25vw'
          }
          className="aspect-[4/3]"
          objectFit="contain"
          imageClassName="transition duration-500 group-hover/card:scale-[1.02]"
        />

        <div className={`pointer-events-none absolute left-3 z-10 flex max-w-[calc(100%-6.5rem)] flex-wrap gap-1.5 ${chipTop}`}>
          <span
            className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm ${
              listingStatus
                ? 'bg-neutral-900/90 text-white'
                : booked
                  ? 'bg-sky-600 text-white'
                  : 'bg-white/95 text-emerald-800'
            }`}
          >
            <span
              className={`h-1.5 w-1.5 rounded-full ${
                listingStatus ? 'bg-white' : booked ? 'bg-white' : 'bg-emerald-500'
              }`}
            />
            {availabilityLabel}
          </span>
        </div>

        <div className={`absolute right-2.5 z-20 flex gap-1.5 ${chipTop}`}>
          <FavoriteButton
            kind="car"
            id={car.id}
            favorited={favorited}
            onChanged={onFavoriteChange}
            className={listingActionChrome}
          />
          <ShareMenu url={href} title={car.title} className={listingActionChrome} />
        </div>
      </div>

      <Link href={href} className={`flex flex-1 flex-col ${medium ? 'p-3.5' : 'px-4 pb-4 pt-3.5'}`}>
        <h3 className="truncate text-[15px] font-bold tracking-tight text-ink">{title}</h3>

        <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
          <MapPin className="h-3 w-3 shrink-0 text-hill" aria-hidden />
          <span className="truncate">{car.locationText}</span>
        </p>

        <p className="mt-2 truncate text-xs text-foreground/60">{facts.join(' · ')}</p>

        {hostLabel ? (
          <p className="mt-1.5 flex items-center gap-1.5 text-xs text-foreground/70">
            {car.verified ? (
              <ShieldCheck className="h-3.5 w-3.5 shrink-0 text-emerald-600" strokeWidth={2.5} aria-label={t('verified')} />
            ) : (
              <Building2 className="h-3.5 w-3.5 shrink-0 text-foreground/45" strokeWidth={2.25} aria-hidden />
            )}
            <span className="truncate">{hostLabel}</span>
          </p>
        ) : null}

        <div className={`mt-auto flex items-end justify-between gap-3 ${showBookCta ? 'pt-3' : 'pt-4'}`}>
          <div className="min-w-0">
            <p className="truncate text-base font-bold tabular-nums leading-tight text-ink">
              {price ? (
                <>
                  {price}
                  <span className="ml-0.5 text-xs font-medium text-muted-foreground">{t('perDay')}</span>
                </>
              ) : (
                t('priceOnRequest')
              )}
            </p>
            {price && rateCity ? (
              <p className="mt-0.5 truncate text-[11px] text-muted-foreground">{t('rateIn', { city: rateCity })}</p>
            ) : null}
          </div>
          {showBookCta ? null : (
            <span className="flex h-8 w-8 shrink-0 items-center justify-center rounded-full bg-secondary text-ink transition group-hover/card:bg-ink group-hover/card:text-white">
              <ArrowRight className="h-4 w-4" strokeWidth={2.5} />
            </span>
          )}
        </div>
        {showBookCta ? (
          <span className="mt-3 inline-flex w-full items-center justify-center gap-1.5 rounded-full bg-ink py-2 text-xs font-bold text-white transition group-hover/card:bg-brand-bright">
            {t('bookNow')}
            <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/card:translate-x-0.5" strokeWidth={2.5} />
          </span>
        ) : null}
      </Link>
    </article>
  );
}
