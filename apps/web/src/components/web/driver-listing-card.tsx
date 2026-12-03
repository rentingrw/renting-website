'use client';

import { ArrowRight, BriefcaseBusiness, Languages, MapPinned } from 'lucide-react';
import Link from 'next/link';

import { useTranslations } from 'next-intl';

import { DriverProfilePhoto } from '@/components/web/driver-profile-photo';
import { FavoriteButton } from '@/components/web/favorite-button';
import { ShareMenu } from '@/components/web/share-menu';
import { listingActionChrome } from '@/components/web/listing-action-chrome';
import type { SearchDriver } from '@/lib/api';
import { driverLeadPrice, driverPublicAreas, isDriverVerified } from '@/lib/driver-listing-price';
import type { SupportedLocale } from '@/i18n/routing';
import type { ListingCardSize } from '@/components/web/car-listing-card';

const CATEGORY_KEYS = {
  city: 'city',
  outstation: 'outstation',
  airport: 'airport',
  chauffeur: 'chauffeur',
  tour_guide: 'tourGuide',
  delivery: 'delivery',
} as const;

const MAX_CATEGORY_CHIPS = 3;

type DriverListingCardProps = {
  driver: SearchDriver;
  locale: SupportedLocale;
  favorited: boolean;
  onFavoriteChange: (next: boolean) => void;
  size?: ListingCardSize;
  showBookCta?: boolean;
};

export function DriverListingCard({
  driver,
  locale,
  favorited,
  onFavoriteChange,
  size = 'default',
  showBookCta = false,
}: DriverListingCardProps) {
  const t = useTranslations('web.listing');
  const tFilters = useTranslations('web.filters');
  const href = `/${locale}/drivers/${driver.id}`;
  const verified = isDriverVerified(driver);
  const lead = driverLeadPrice(driver);
  const booked = Boolean(driver.isBookedNow);
  const medium = size === 'medium';
  const areasLabel = driverPublicAreas(driver);
  const categories = (driver.categories ?? []).filter(
    (category): category is keyof typeof CATEGORY_KEYS => category in CATEGORY_KEYS,
  );
  const shownCategories = categories.slice(0, MAX_CATEGORY_CHIPS);
  const hiddenCategories = categories.length - shownCategories.length;
  const languages = (driver.languages ?? []).map((code) => code.toUpperCase()).join(' · ');

  return (
    <article
      className="group/card relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft-sm transition duration-300 hover:shadow-card"
    >
      <div className="absolute right-2.5 top-3 z-20 flex gap-1.5">
        <FavoriteButton
          kind="driver"
          id={driver.id}
          favorited={favorited}
          onChanged={onFavoriteChange}
          className={listingActionChrome}
        />
        <ShareMenu url={href} title={driver.fullName} className={listingActionChrome} />
      </div>

      <Link href={href} className="flex flex-1 flex-col">
        <div className="relative">
          <DriverProfilePhoto
            name={driver.fullName}
            photoUrl={driver.profilePhotoUrl}
            variant="card"
            verified={verified}
            className={medium ? 'aspect-[5/3]' : 'aspect-[3/2]'}
          />
          {booked ? (
            <span className="absolute bottom-3 right-3 z-10 rounded-full bg-sky-600 px-2.5 py-1 text-[11px] font-bold text-white shadow-sm">
              {t('booked')}
            </span>
          ) : null}
        </div>

        <div className={`flex flex-1 flex-col ${medium ? 'p-3.5' : 'px-4 pb-4 pt-3.5'}`}>
          <h3 className="truncate text-[15px] font-bold tracking-tight text-ink">{driver.fullName}</h3>

          <p className="mt-1 flex flex-wrap items-center gap-x-2.5 gap-y-1 text-xs text-muted-foreground">
            <span className="inline-flex items-center gap-1">
              <BriefcaseBusiness className="h-3 w-3 shrink-0 text-sun" strokeWidth={2.25} aria-hidden />
              {t('yearsExp', { count: driver.yearsExperience })}
            </span>
            {languages ? (
              <span className="inline-flex items-center gap-1">
                <Languages className="h-3 w-3 shrink-0 text-foreground/45" strokeWidth={2.25} aria-hidden />
                {languages}
              </span>
            ) : null}
          </p>

          {shownCategories.length > 0 ? (
            <p className="mt-2 truncate text-xs text-foreground/60">
              {shownCategories.map((category) => tFilters(CATEGORY_KEYS[category])).join(' · ')}
              {hiddenCategories > 0 ? ` · +${hiddenCategories}` : ''}
            </p>
          ) : null}

          {areasLabel ? (
            <p className="mt-1.5 flex items-center gap-1 text-xs text-muted-foreground">
              <MapPinned className="h-3 w-3 shrink-0 text-hill" strokeWidth={2.25} aria-hidden />
              <span className="truncate">{areasLabel}</span>
            </p>
          ) : null}

          <div className={`mt-auto flex items-end justify-between gap-3 ${showBookCta ? 'pt-3' : 'pt-4'}`}>
            <div className="min-w-0">
              <p className="text-[11px] text-muted-foreground">{t('priceFrom')}</p>
              <p className="truncate text-base font-bold tabular-nums leading-tight text-ink">
                {lead ? (
                  <>
                    {lead.amount}
                    <span className="ml-0.5 text-xs font-medium text-muted-foreground">
                      {lead.unit === 'hour' ? t('perHour') : t('perDay')}
                    </span>
                  </>
                ) : (
                  <span className="text-sm text-muted-foreground">{t('priceOnRequest')}</span>
                )}
              </p>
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
        </div>
      </Link>
    </article>
  );
}
