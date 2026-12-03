'use client';

import { useAuth } from '@clerk/nextjs';
import { DashboardHeader } from '@/components/web/dashboard-header';
import { DashboardNav, dashboardLeadClass, dashboardShellClass, dashboardTitleClass, resolveDashboardNavKey } from '@/components/web/dashboard-nav';
import { InitialsAvatar } from '@/components/web/initials-avatar';
import { isSupportedLocale, routing, type SupportedLocale } from '@/i18n/routing';
import {
  getFavorites, removeFavorite,
  getDriverFavorites, removeDriverFavorite,
  getMe,
  type FavoriteItem, type DriverFavoriteItem, type MeResponse,
} from '@/lib/api';
import { Car, Heart, MapPin, Trash2, User } from 'lucide-react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { MediaImage } from '@/components/web/media-image';

type FavoritesPageProps = {
  params: Promise<{ locale: string }>;
};

type Tab = 'cars' | 'drivers';

export default function FavoritesPage({ params }: FavoritesPageProps) {
  const pathname = usePathname();
  const [locale, setLocale] = useState<SupportedLocale>(routing.defaultLocale);
  const [profile, setProfile] = useState<MeResponse | null>(null);
  const [activeTab, setActiveTab] = useState<Tab>('cars');
  const [carFavorites, setCarFavorites] = useState<FavoriteItem[]>([]);
  const [driverFavorites, setDriverFavorites] = useState<DriverFavoriteItem[]>([]);
  const [loading, setLoading] = useState(true);
  const [removing, setRemoving] = useState<string | null>(null);
  const { isSignedIn, getToken } = useAuth();

  useEffect(() => {
    let cancelled = false;
    async function resolveParams() {
      const routeParams = await params;
      if (!cancelled && isSupportedLocale(routeParams.locale)) setLocale(routeParams.locale);
    }
    resolveParams();
    return () => { cancelled = true; };
  }, [params]);

  useEffect(() => {
    let cancelled = false;
    async function load() {
      if (!isSignedIn) { setLoading(false); return; }
      setLoading(true);
      try {
        const token = await getToken();
        if (token && !cancelled) {
          const [cars, drivers, me] = await Promise.all([
            getFavorites(token).catch(() => []),
            getDriverFavorites(token).catch(() => []),
            getMe(token).catch(() => null),
          ]);
          if (!cancelled) {
            setCarFavorites(cars);
            setDriverFavorites(drivers);
            setProfile(me);
          }
        }
      } catch {
        // silently fail
      } finally {
        if (!cancelled) setLoading(false);
      }
    }
    load();
    return () => { cancelled = true; };
  }, [isSignedIn, getToken]);

  async function handleRemoveCar(carListingId: string) {
    const token = await getToken();
    if (!token) return;
    setRemoving(carListingId);
    try {
      await removeFavorite(token, carListingId);
      setCarFavorites((prev) => prev.filter((f) => f.carListing.id !== carListingId));
    } catch {
      // silently fail
    } finally {
      setRemoving(null);
    }
  }

  async function handleRemoveDriver(driverProfileId: string) {
    const token = await getToken();
    if (!token) return;
    setRemoving(driverProfileId);
    try {
      await removeDriverFavorite(token, driverProfileId);
      setDriverFavorites((prev) => prev.filter((f) => f.driverProfile.id !== driverProfileId));
    } catch {
      // silently fail
    } finally {
      setRemoving(null);
    }
  }

  const activeCars = carFavorites.filter(
    (f) => f.carListing.status !== 'deleted' && f.carListing.status !== 'archived',
  );

  const isEmpty = activeCars.length === 0 && driverFavorites.length === 0;

  return (
    <div className="min-h-screen bg-background">
      <DashboardHeader
        locale={locale}
        onLocaleChange={() => {}}
        notifications={[]}
        onClearNotifications={() => {}}
      />
      {profile ? (
        <DashboardNav
          locale={locale}
          roles={profile.roles}
          hasTaxiProfile={profile.hasTaxiProfile}
          hasDriverProfile={profile.hasDriverProfile}
          active={resolveDashboardNavKey(pathname, null, null, 'favorites')}
        />
      ) : null}

      <main className={dashboardShellClass}>
        <h1 className={dashboardTitleClass}>Favorites</h1>
        <p className={dashboardLeadClass}>Cars and drivers you've saved.</p>

        {/* Tabs */}
        {!loading && !isEmpty && (
          <div className="mt-5 inline-flex rounded-xl border border-border bg-white p-1">
            <button
              type="button"
              onClick={() => setActiveTab('cars')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold ${
                activeTab === 'cars' ? 'bg-ink text-white' : 'text-foreground/70'
              }`}
            >
              <Car className="h-3.5 w-3.5" />
              Cars
              {activeCars.length > 0 ? <span className="text-xs opacity-70">{activeCars.length}</span> : null}
            </button>
            <button
              type="button"
              onClick={() => setActiveTab('drivers')}
              className={`inline-flex items-center gap-1.5 rounded-lg px-3 py-1.5 text-[13px] font-semibold ${
                activeTab === 'drivers' ? 'bg-ink text-white' : 'text-foreground/70'
              }`}
            >
              <User className="h-3.5 w-3.5" />
              Drivers
              {driverFavorites.length > 0 ? <span className="text-xs opacity-70">{driverFavorites.length}</span> : null}
            </button>
          </div>
        )}

        {loading ? (
          <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {Array.from({ length: 4 }).map((_, i) => (
              <div key={i} className="h-56 animate-pulse rounded-2xl border border-border bg-muted" />
            ))}
          </div>
        ) : isEmpty ? (
          <div className="mt-16 flex flex-col items-center justify-center text-center">
            <div className="flex h-14 w-14 items-center justify-center rounded-full bg-muted">
              <Heart className="h-6 w-6 text-muted-foreground" />
            </div>
            <h2 className="mt-4 text-lg font-bold text-ink">No favorites yet</h2>
            <p className="mt-2 max-w-sm text-sm font-medium text-muted-foreground">
              Browse cars and drivers then tap the heart icon to save them here for later.
            </p>
            <div className="mt-8 flex flex-wrap justify-center gap-3">
              <Link
                href={`/${locale}/cars`}
                className="rounded-full border border-border bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-muted"
              >
                Browse cars
              </Link>
              <Link
                href={`/${locale}/drivers`}
                className="rounded-full border border-border bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-muted"
              >
                Find drivers
              </Link>
              <Link
                href={`/${locale}/taxi-drivers`}
                className="rounded-full bg-ink px-4 py-2 text-sm font-semibold text-white hover:bg-brand-bright"
              >
                Taxis
              </Link>
            </div>
          </div>
        ) : activeTab === 'cars' ? (
          activeCars.length === 0 ? (
            <div className="mt-12 flex flex-col items-center justify-center text-center">
              <Car className="h-12 w-12 text-neutral-300" />
              <p className="mt-4 text-sm font-medium text-muted-foreground">No car favorites yet.</p>
              <Link href={`/${locale}/cars`} className="mt-4 rounded-full border border-border bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-muted">
                Browse Cars
              </Link>
            </div>
          ) : (
            <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {activeCars.map((fav) => {
                const car = fav.carListing;
                const photo = car.photos?.[0];
                return (
                  <article
                    key={fav.id}
                    className="overflow-hidden rounded-2xl border border-border/70 bg-white shadow-soft-sm"
                  >
                    <Link href={`/${locale}/cars/${car.id}`} className="block">
                      <div className="relative aspect-[4/3] overflow-hidden bg-[#0f1413]">
                        {photo ? (
                          <MediaImage src={photo} alt={car.title} fill sizes="(max-width: 640px) 100vw, 50vw" className="object-contain" />
                        ) : (
                          <div className="flex h-full items-center justify-center">
                            <Car className="h-10 w-10 text-neutral-300" />
                          </div>
                        )}
                      </div>
                      <div className="p-4">
                        <h3 className="text-[15px] font-bold leading-tight text-ink">{car.title}</h3>
                        <p className="mt-0.5 text-xs font-semibold text-muted-foreground">
                          {car.year} {car.brand} {car.model}
                        </p>
                        <div className="mt-2 flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" />
                          {car.locationText}
                        </div>
                      </div>
                    </Link>
                    <div className="flex items-center justify-between border-t border-border px-4 py-3">
                      <span className="text-xs font-semibold text-muted-foreground">by {car.owner.fullName}</span>
                      <button
                        type="button"
                        onClick={() => handleRemoveCar(car.id)}
                        disabled={removing === car.id}
                        className="flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        ) : (
          driverFavorites.length === 0 ? (
            <div className="mt-12 flex flex-col items-center justify-center text-center">
              <User className="h-12 w-12 text-neutral-300" />
              <p className="mt-4 text-sm font-medium text-muted-foreground">No driver favorites yet.</p>
              <Link href={`/${locale}/drivers`} className="mt-4 rounded-full border border-border bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-muted">
                Find Drivers
              </Link>
            </div>
          ) : (
            <div className="mt-5 grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
              {driverFavorites.map((fav) => {
                const dp = fav.driverProfile;
                return (
                  <article
                    key={fav.id}
                    className="overflow-hidden rounded-2xl border border-border/70 bg-white shadow-soft-sm"
                  >
                    <Link href={`/${locale}/drivers/${dp.id}`} className="block">
                      <div className="flex items-center gap-3 border-b border-border bg-[#f6f4ef] p-4">
                        <InitialsAvatar
                          name={dp.user.fullName}
                          src={dp.user.avatarUrl}
                          size={56}
                          shape="portrait"
                        />
                        <div className="min-w-0">
                          <h3 className="truncate text-[15px] font-bold text-ink">{dp.user.fullName}</h3>
                          <p className="text-xs font-semibold capitalize text-muted-foreground">
                            {dp.driverCategory.replace(/_/g, ' ')}
                          </p>
                        </div>
                      </div>
                      <div className="p-4 space-y-1">
                        <div className="flex items-center gap-1 text-xs font-medium text-muted-foreground">
                          <MapPin className="h-3.5 w-3.5 shrink-0 text-brand" />
                          {dp.primaryCity}
                        </div>
                        <p className="text-sm font-bold text-ink">
                          {Number(dp.dailyRateRwf).toLocaleString()} RWF/day
                        </p>
                        {dp.completedTrips > 0 ? (
                          <p className="text-xs font-semibold text-muted-foreground">
                            {dp.completedTrips} {dp.completedTrips === 1 ? 'trip' : 'trips'} completed
                          </p>
                        ) : null}
                      </div>
                    </Link>
                    <div className="flex justify-end border-t border-border px-4 py-3">
                      <button
                        type="button"
                        onClick={() => handleRemoveDriver(dp.id)}
                        disabled={removing === dp.id}
                        className="flex items-center gap-1 rounded border border-red-200 bg-red-50 px-2 py-1 text-xs font-bold text-red-600 hover:bg-red-100 disabled:opacity-50"
                      >
                        <Trash2 className="h-3 w-3" />
                        Remove
                      </button>
                    </div>
                  </article>
                );
              })}
            </div>
          )
        )}
      </main>
    </div>
  );
}
