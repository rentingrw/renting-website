'use client';

import Link from 'next/link';
import { Car, CarTaxiFront, ChevronRight, UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';

import { Button } from '@rentingi/ui';

import { MediaImage } from '@/components/web/media-image';
import { MarketplaceVisibilityControl, marketplaceVisibilityFromCarStatus, marketplaceVisibilityFromTaxiStatus, type MarketplaceVisibility } from '@/components/web/marketplace-visibility-control';
import type { DriverProfileFull, MeResponse, OwnerCar, TaxiDriverMe } from '@/lib/api';
import { formatCurrencyRwf } from '@/lib/format';
import type { SupportedLocale } from '@/i18n/routing';
import { stockImages } from '@/lib/stock-images';

export type OverviewBooking = {
  key: string;
  title: string;
  status: string;
  startAt: string;
  amountRwf: number;
};

type DashboardOverviewProps = {
  locale: SupportedLocale;
  profile: MeResponse;
  cars: OwnerCar[];
  bookings: OverviewBooking[];
  driverProfile: DriverProfileFull | null;
  taxiProfile: TaxiDriverMe | null;
  onOpenBookings: () => void;
  onOpenCars: () => void;
  onNewListing?: () => void;
  onCarVisibilityChange?: (car: OwnerCar, status: MarketplaceVisibility) => void;
  onDriverVisibilityChange?: (status: MarketplaceVisibility) => void;
  onTaxiVisibilityChange?: (status: MarketplaceVisibility) => void;
  canSetCarVisibility?: (car: OwnerCar) => boolean;
};

function countCarsByBucket(cars: OwnerCar[]) {
  return {
    active: cars.filter((c) => c.status === 'active').length,
    hidden: cars.filter((c) => c.status === 'inactive' || c.status === 'paused' || c.status === 'booked').length,
    draft: cars.filter((c) => ['draft', 'pending_approval', 'rejected'].includes(c.status)).length,
  };
}

function statusBadgeClass(status: string): string {
  if (status === 'active' || status === 'approved') return 'bg-emerald-50 text-emerald-800';
  if (status === 'pending' || status === 'pending_approval') return 'bg-amber-50 text-amber-800';
  if (status === 'booked' || status === 'confirmed') return 'bg-sky-600 text-white';
  if (status === 'rejected' || status === 'cancelled') return 'bg-red-50 text-red-700';
  return 'bg-muted text-muted-foreground';
}

function formatStatusLabel(status: string): string {
  return status.replaceAll('_', ' ');
}

export function DashboardOverview({
  locale,
  profile,
  cars,
  bookings,
  driverProfile,
  taxiProfile,
  onOpenBookings,
  onOpenCars,
  onNewListing,
  onCarVisibilityChange,
  onDriverVisibilityChange,
  onTaxiVisibilityChange,
  canSetCarVisibility,
}: DashboardOverviewProps) {
  const t = useTranslations('web.app.overview');
  const isCarOwner = profile.roles.includes('car_owner') || cars.length > 0;
  const isDriver = profile.roles.includes('driver') || profile.hasDriverProfile;
  const isTaxi = Boolean(profile.hasTaxiProfile || taxiProfile);

  const carBuckets = countCarsByBucket(cars);
  const previewCars = cars.slice(0, 4);
  const pendingBookings = bookings.filter((b) => b.status === 'pending').length;
  const activeBookings = bookings.filter((b) => b.status === 'confirmed' || b.status === 'active').length;
  const previewBookings = bookings.slice(0, 4);

  const showAssetSections = isCarOwner || isDriver || isTaxi;
  const partnerStatus = profile.companyPartnerApplication?.status;
  const showBecomePartner =
    partnerStatus !== 'approved' && profile.hosterProfile?.hostType !== 'company';

  return (
    <div className="space-y-8">
      {showBecomePartner ? (
        <section className="flex flex-col gap-3 rounded-2xl border border-border/70 bg-white px-4 py-4 sm:flex-row sm:items-center sm:justify-between">
          <div className="min-w-0">
            <h2 className="text-sm font-semibold text-ink">{t('partnerTitle')}</h2>
            <p className="mt-1 text-[13px] text-muted-foreground">{t('partnerHint')}</p>
            {partnerStatus === 'pending_approval' ? (
              <p className="mt-2 text-xs font-semibold text-amber-800">{t('partnerPending')}</p>
            ) : partnerStatus === 'rejected' ? (
              <p className="mt-2 text-xs font-semibold text-red-700">{t('partnerRejected')}</p>
            ) : null}
          </div>
          <Link
            href={`/${locale}/app/become-partner`}
            className="inline-flex shrink-0 items-center justify-center rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-brand-bright"
          >
            {partnerStatus === 'pending_approval' ? t('partnerViewStatus') : t('partnerCta')}
          </Link>
        </section>
      ) : null}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <button
          type="button"
          onClick={onOpenBookings}
          className="rounded-2xl border border-border/70 bg-white p-4 text-left transition hover:border-ink/30"
        >
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('bookingsTitle')}</p>
          <p className="mt-2 text-2xl font-bold text-ink">{bookings.length}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {pendingBookings > 0 ? t('pendingBookings', { count: pendingBookings }) : t('upcomingBookings', { count: activeBookings })}
          </p>
        </button>

        {isCarOwner ? (
          <button
            type="button"
            onClick={onOpenCars}
            className="rounded-2xl border border-border/70 bg-white p-4 text-left transition hover:border-ink/30"
          >
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('carsTitle')}</p>
            <p className="mt-2 text-2xl font-bold text-ink">{cars.length}</p>
            <p className="mt-1 text-xs text-muted-foreground">
              {carBuckets.active} {t('statsActive').toLowerCase()} · {carBuckets.draft} {t('statsDraft').toLowerCase()}
            </p>
          </button>
        ) : null}

        {isDriver ? (
          <div className="rounded-2xl border border-border/70 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('driverTitle')}</p>
            <p className="mt-2 text-lg font-bold capitalize text-ink">
              {driverProfile ? formatStatusLabel(driverProfile.status ?? 'draft') : t('noDriverShort')}
            </p>
            {driverProfile ? (
              <p className="mt-1 text-xs text-muted-foreground">{driverProfile.primaryCity}</p>
            ) : null}
          </div>
        ) : null}

        {isTaxi ? (
          <div className="rounded-2xl border border-border/70 bg-white p-4">
            <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('taxiTitle')}</p>
            <p className="mt-2 text-lg font-bold capitalize text-ink">
              {taxiProfile ? formatStatusLabel(taxiProfile.status) : t('noTaxiShort')}
            </p>
            {taxiProfile ? (
              <p className="mt-1 text-xs text-muted-foreground">{taxiProfile.city}</p>
            ) : null}
          </div>
        ) : null}
      </div>

      {!showAssetSections && bookings.length === 0 ? (
        <div className="rounded-xl border border-dashed border-border px-4 py-10 text-center">
          <p className="text-sm text-muted-foreground">{t('renterEmpty')}</p>
          <Link
            href={`/${locale}`}
            className="mt-4 inline-block rounded-md bg-brand px-4 py-2 text-sm font-semibold text-white hover:bg-brand-hover"
          >
            {t('searchMarketplace')}
          </Link>
        </div>
      ) : null}

      {bookings.length > 0 ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h2 className="text-lg font-bold text-ink">{t('bookingsTitle')}</h2>
            <button type="button" onClick={onOpenBookings} className="text-sm font-semibold text-ink underline-offset-2 hover:underline">
              {t('viewAll')}
            </button>
          </div>
          <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border/70 bg-white">
            {previewBookings.map((booking) => (
              <button
                key={booking.key}
                type="button"
                onClick={onOpenBookings}
                className="flex w-full items-center gap-3 px-4 py-3 text-left hover:bg-muted/50"
              >
                <div className="min-w-0 flex-1">
                  <p className="truncate text-sm font-semibold text-foreground">{booking.title}</p>
                  <p className="text-xs text-muted-foreground">
                    {new Date(booking.startAt).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}
                    {' · '}
                    {formatCurrencyRwf(booking.amountRwf)}
                  </p>
                </div>
                <span className={`shrink-0 rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${statusBadgeClass(booking.status)}`}>
                  {formatStatusLabel(booking.status)}
                </span>
              </button>
            ))}
          </div>
        </section>
      ) : null}

      {isCarOwner ? (
        <section className="space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <Car className="h-4 w-4 text-ink/70" aria-hidden />
                <h2 className="text-lg font-bold text-ink">{t('carsTitle')}</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{t('carsLimitHint')}</p>
            </div>
            <div className="flex items-center gap-2">
              {onNewListing ? (
                <Button size="sm" variant="outline" onClick={onNewListing}>
                  {t('addCar')}
                </Button>
              ) : null}
              <button type="button" onClick={onOpenCars} className="inline-flex items-center gap-0.5 text-sm font-semibold text-ink underline-offset-2 hover:underline">
                {t('manage')}
                <ChevronRight className="h-3.5 w-3.5" />
              </button>
            </div>
          </div>

          {cars.length === 0 ? (
            <div className="rounded-xl border border-dashed border-border p-6 text-center">
              <p className="text-sm text-muted-foreground">{t('noCars')}</p>
              <Link href={`/${locale}/onboard/car`} className="mt-3 inline-block text-sm font-bold text-brand hover:underline">
                {t('addCar')}
              </Link>
            </div>
          ) : (
            <>
              <div className="flex flex-wrap gap-2 text-xs">
                <span className="rounded-full bg-emerald-50 px-2.5 py-1 font-semibold text-emerald-800">
                  {t('statsActive')}: {carBuckets.active}
                </span>
                <span className="rounded-full bg-muted px-2.5 py-1 font-semibold text-muted-foreground">
                  {t('statsHidden')}: {carBuckets.hidden}
                </span>
                {carBuckets.draft > 0 ? (
                  <span className="rounded-full bg-amber-50 px-2.5 py-1 font-semibold text-amber-800">
                    {t('statsDraft')}: {carBuckets.draft}
                  </span>
                ) : null}
              </div>
              <div className="divide-y divide-border overflow-hidden rounded-2xl border border-border/70 bg-white">
                {previewCars.map((car) => {
                  const photo =
                    car.photos?.[0] ??
                    stockImages.cars[car.vehicleType as keyof typeof stockImages.cars] ??
                    stockImages.carPlaceholder;
                  const vis = marketplaceVisibilityFromCarStatus(car.status);
                  const showVis =
                    Boolean(vis && onCarVisibilityChange && canSetCarVisibility?.(car));
                  return (
                    <div
                      key={car.id}
                      className="flex flex-col gap-2 px-4 py-3 sm:flex-row sm:items-center sm:justify-between sm:gap-3"
                    >
                      <Link
                        href={`/${locale}/cars/${car.id}`}
                        className="flex min-w-0 flex-1 items-center gap-3 rounded-md transition hover:bg-muted/40"
                      >
                        <div className="relative aspect-[4/3] h-14 w-[4.67rem] shrink-0 overflow-hidden rounded-xl bg-[#0f1413]">
                          <MediaImage src={photo} alt="" fill className="object-contain" sizes="64px" />
                        </div>
                        <div className="min-w-0 flex-1">
                          <p className="truncate text-sm font-bold text-ink">{car.title}</p>
                          <p className="text-xs text-muted-foreground">
                            {formatCurrencyRwf(car.dailyRateInCityRwf)} / day
                          </p>
                        </div>
                      </Link>
                      <div className="flex flex-wrap items-center gap-2 sm:shrink-0">
                        <span
                          className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${statusBadgeClass(car.status)}`}
                        >
                          {formatStatusLabel(car.status)}
                        </span>
                        {showVis && vis ? (
                          <MarketplaceVisibilityControl
                            size="sm"
                            value={vis}
                            onChange={(next) => onCarVisibilityChange!(car, next)}
                          />
                        ) : null}
                      </div>
                    </div>
                  );
                })}
              </div>
            </>
          )}
        </section>
      ) : null}

      {isDriver ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <UserRound className="h-4 w-4 text-ink/70" aria-hidden />
                <h2 className="text-lg font-bold text-ink">{t('driverTitle')}</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{t('singleProfileHint')}</p>
            </div>
            {driverProfile ? (
              <Link
                href={`/${locale}/app/driver-profile`}
                className="inline-flex items-center gap-0.5 text-sm font-semibold text-ink underline-offset-2 hover:underline"
              >
                {t('manage')}
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>
          {driverProfile ? (
            <div className="rounded-2xl border border-border/70 bg-white p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div>
                  <p className="font-semibold text-foreground">{driverProfile.fullName}</p>
                  <p className="mt-1 text-sm text-muted-foreground">
                    {driverProfile.primaryCity} · {driverProfile.yearsExperience} yrs · {formatCurrencyRwf(driverProfile.dailyRateRwf)}/day
                  </p>
                  <p className="mt-2 text-xs text-muted-foreground capitalize">
                    {formatStatusLabel(driverProfile.status ?? 'draft')}
                    {driverProfile.completedTrips > 0 ? ` · ${driverProfile.completedTrips} trips` : ''}
                  </p>
                </div>
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${statusBadgeClass(driverProfile.status ?? 'draft')}`}>
                  {formatStatusLabel(driverProfile.status ?? 'draft')}
                </span>
              </div>
              {driverProfile.status === 'approved' && onDriverVisibilityChange ? (
                <div className="mt-4">
                  <MarketplaceVisibilityControl
                    value={(driverProfile.marketplaceVisibility as MarketplaceVisibility) ?? 'active'}
                    onChange={onDriverVisibilityChange}
                  />
                </div>
              ) : null}
              <div className="mt-4 flex flex-wrap gap-2 text-xs text-muted-foreground">
                <span>{t('driverPending', { count: driverProfile.bookingStats.pending })}</span>
                <span>·</span>
                <span>{t('driverActive', { count: driverProfile.bookingStats.active })}</span>
                <span>·</span>
                <span>{t('driverCompleted', { count: driverProfile.bookingStats.completed })}</span>
              </div>
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-6 text-center">
              <p className="text-sm text-muted-foreground">{t('noDriver')}</p>
            </div>
          )}
        </section>
      ) : null}

      {isTaxi ? (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-2">
            <div>
              <div className="flex items-center gap-2">
                <CarTaxiFront className="h-4 w-4 text-ink/70" aria-hidden />
                <h2 className="text-lg font-bold text-ink">{t('taxiTitle')}</h2>
              </div>
              <p className="mt-0.5 text-xs text-muted-foreground">{t('singleProfileHint')}</p>
            </div>
            {taxiProfile ? (
              <Link
                href={`/${locale}/app/taxi`}
                className="inline-flex items-center gap-0.5 text-sm font-semibold text-ink underline-offset-2 hover:underline"
              >
                {t('manage')}
                <ChevronRight className="h-3.5 w-3.5" />
              </Link>
            ) : null}
          </div>
          {taxiProfile ? (
            <div className="rounded-2xl border border-border/70 bg-white p-4">
              <p className="font-semibold text-foreground">{taxiProfile.fullName}</p>
              <p className="mt-1 text-sm text-muted-foreground">
                {taxiProfile.workLocationText ?? taxiProfile.city}
                {taxiProfile.carModel ? ` · ${taxiProfile.carModel}` : ''}
                {taxiProfile.plate ? ` · ${taxiProfile.plate}` : ''}
              </p>
              <p className="mt-2 flex flex-wrap items-center gap-2 text-xs">
                <span className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${statusBadgeClass(taxiProfile.status)}`}>
                  {taxiProfile.status === 'pending'
                    ? t('taxiAwaitingApproval')
                    : taxiProfile.status === 'rejected'
                      ? t('taxiRejected')
                      : formatStatusLabel(taxiProfile.status)}
                </span>
                <span className="text-muted-foreground">{taxiProfile.seats} seats</span>
              </p>
              {taxiProfile.status === 'pending' || taxiProfile.status === 'rejected' ? (
                <p className="mt-2 text-xs text-muted-foreground">
                  {taxiProfile.status === 'rejected' ? t('taxiRejectedHint') : t('taxiAwaitingApprovalHint')}
                </p>
              ) : null}
              {onTaxiVisibilityChange && marketplaceVisibilityFromTaxiStatus(taxiProfile.status) ? (
                <div className="mt-4">
                  <MarketplaceVisibilityControl
                    value={marketplaceVisibilityFromTaxiStatus(taxiProfile.status)!}
                    onChange={onTaxiVisibilityChange}
                  />
                </div>
              ) : null}
            </div>
          ) : (
            <div className="rounded-xl border border-dashed border-border p-6 text-center">
              <p className="text-sm text-muted-foreground">{t('noTaxi')}</p>
            </div>
          )}
        </section>
      ) : null}

      {profile.hosterProfile?.companyName || profile.hosterProfile?.workAddress ? (
        <section className="rounded-2xl border border-border/70 bg-white p-4">
          <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">{t('hostProfile')}</p>
          {profile.hosterProfile.companyName ? (
            <p className="mt-1 text-sm font-semibold text-foreground">{profile.hosterProfile.companyName}</p>
          ) : null}
          {profile.hosterProfile.workAddress ? (
            <p className="mt-0.5 text-sm text-muted-foreground">{profile.hosterProfile.workAddress}</p>
          ) : null}
        </section>
      ) : null}
    </div>
  );
}
