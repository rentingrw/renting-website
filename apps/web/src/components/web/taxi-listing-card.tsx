'use client';

import { ArrowRight, MapPin, Phone } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { InitialsAvatar } from '@/components/web/initials-avatar';
import { MediaImage } from '@/components/web/media-image';
import { ShareMenu } from '@/components/web/share-menu';
import { listingActionChrome } from '@/components/web/listing-action-chrome';
import type { SupportedLocale } from '@/i18n/routing';
import type { ListingCardSize } from '@/components/web/car-listing-card';
import { taxiCarPhotos } from '@/lib/taxi-photos';

export type TaxiCardData = {
  id: string;
  fullName: string;
  phone: string;
  city: string;
  seats: number;
  carModel?: string | null;
  vehicleType?: string | null;
  photos?: string[];
  photoUrl?: string | null;
  profilePhotoUrl?: string | null;
  status?: string | null;
};

type TaxiListingCardProps = {
  taxi: TaxiCardData;
  locale: SupportedLocale;
  size?: ListingCardSize;
  showContactCta?: boolean;
};

export function TaxiListingCard({ taxi, locale, size = 'default', showContactCta = false }: TaxiListingCardProps) {
  const t = useTranslations('web.listing');
  const href = `/${locale}/taxi-drivers/${taxi.id}`;
  const carPhoto = taxiCarPhotos(taxi)[0] ?? null;
  const profilePhoto = taxi.profilePhotoUrl ?? null;
  const booked = taxi.status === 'booked';
  const medium = size === 'medium';
  const vehicle = taxi.carModel ?? (taxi.vehicleType ? taxi.vehicleType.replace(/_/g, ' ') : null);

  return (
    <article
      className="group/card relative flex flex-col overflow-hidden rounded-2xl border border-border/70 bg-card shadow-soft-sm transition duration-300 hover:shadow-card"
    >
      <div className="absolute right-2.5 top-3 z-20">
        <ShareMenu
          url={href}
          title={taxi.fullName}
          text={`${taxi.fullName} — taxi in ${taxi.city}. Call ${taxi.phone}.`}
          className={listingActionChrome}
        />
      </div>

      <Link href={href} className="flex flex-1 flex-col">
        <div className={`relative w-full overflow-hidden ${medium ? 'aspect-[5/3]' : 'aspect-[3/2]'}`}>
          {carPhoto ? (
            <>
              <MediaImage
                src={carPhoto}
                alt=""
                fill
                sizes="(max-width:640px) 80vw, 360px"
                className="object-cover transition duration-500 group-hover/card:scale-[1.03]"
              />
              <div className="absolute bottom-3 left-3 z-10 rounded-full shadow-md ring-2 ring-white">
                <InitialsAvatar name={taxi.fullName} src={profilePhoto} size={medium ? 48 : 56} className="!border-0 !bg-white" />
              </div>
            </>
          ) : (
            // No car photo yet: a taxi-yellow plate with the driver in the middle, so the card still reads as a taxi.
            <div className="taxi-plate flex h-full items-center justify-center">
              <div className="rounded-full shadow-[0_10px_24px_rgba(20,34,31,0.25)] ring-4 ring-white">
                <InitialsAvatar
                  name={taxi.fullName}
                  src={profilePhoto}
                  size={medium ? 76 : 88}
                  className="!border-0 !bg-white"
                />
              </div>
            </div>
          )}

          <span className="absolute left-3 top-3 z-10 flex flex-wrap gap-1.5">
            <span className="rounded-full bg-ink px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-sun shadow-sm">
              Taxi
            </span>
            <span
              className={`inline-flex items-center gap-1.5 rounded-full px-2.5 py-1 text-[11px] font-bold shadow-sm ${
                booked ? 'bg-sky-600 text-white' : 'bg-white/95 text-emerald-800'
              }`}
            >
              <span className={`h-1.5 w-1.5 rounded-full ${booked ? 'bg-white' : 'bg-emerald-500'}`} />
              {booked ? t('booked') : t('available')}
            </span>
          </span>
        </div>

        <div className={`flex flex-1 flex-col ${medium ? 'p-3.5' : 'px-4 pb-4 pt-3.5'}`}>
          <h3 className="truncate text-[15px] font-bold tracking-tight text-ink">{taxi.fullName}</h3>
          <p className="mt-1 flex items-center gap-1 text-xs text-muted-foreground">
            <MapPin className="h-3 w-3 shrink-0 text-hill" aria-hidden />
            <span className="truncate">{taxi.city}</span>
          </p>
          <p className="mt-2 truncate text-xs text-foreground/60">
            {[t('seatsCount', { count: taxi.seats }), vehicle].filter(Boolean).join(' · ')}
          </p>

          <div className="mt-auto flex items-center pt-4">
            <span
              className={`inline-flex shrink-0 items-center gap-1.5 rounded-full px-3.5 py-2 text-xs font-bold transition ${
                showContactCta
                  ? 'bg-sun text-ink group-hover/card:brightness-105'
                  : 'bg-secondary text-ink group-hover/card:bg-ink group-hover/card:text-white'
              }`}
            >
              <Phone className="h-3.5 w-3.5" strokeWidth={2.5} />
              {t('contact')}
              <ArrowRight className="h-3.5 w-3.5 transition-transform group-hover/card:translate-x-0.5" strokeWidth={2.5} />
            </span>
          </div>
        </div>
      </Link>
    </article>
  );
}
