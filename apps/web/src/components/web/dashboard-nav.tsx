'use client';

import Link from 'next/link';
import { useTranslations } from 'next-intl';

import type { AppRole, OwnerCar } from '@/lib/api';
import type { SupportedLocale } from '@/i18n/routing';

export type CarListingFilter = 'all' | 'active' | 'inactive' | 'booked';

export type DashboardNavKey =
  | 'overview'
  | 'cars'
  | 'cars-active'
  | 'cars-inactive'
  | 'cars-booked'
  | 'taxi'
  | 'bookings'
  | 'driver-profile'
  | 'favorites'
  | 'settings'
  | 'off';

/** Shared width so the header, nav, and page content share one left edge. */
export const dashboardShellClass = 'mx-auto w-full max-w-6xl px-4 py-6 sm:px-6 md:py-8';
export const dashboardTitleClass = 'font-display text-2xl font-bold text-ink';
export const dashboardLeadClass = 'mt-1 text-sm text-muted-foreground';

type DashboardNavProps = {
  locale: SupportedLocale;
  roles: AppRole[];
  hasTaxiProfile?: boolean;
  hasDriverProfile?: boolean;
  active: DashboardNavKey;
};

type NavItem = {
  key: DashboardNavKey;
  href: string;
  labelKey:
    | 'overview'
    | 'cars'
    | 'filterActive'
    | 'filterInactive'
    | 'filterBooked'
    | 'myTaxi'
    | 'bookings'
    | 'driverProfile'
    | 'settings';
  label?: 'favorites';
};

function buildNavItems(
  locale: SupportedLocale,
  roles: AppRole[],
  hasTaxiProfile?: boolean,
  hasDriverProfile?: boolean,
): NavItem[] {
  const items: NavItem[] = [
    { key: 'overview', href: `/${locale}/app?section=overview`, labelKey: 'overview' },
    { key: 'bookings', href: `/${locale}/app?section=bookings`, labelKey: 'bookings' },
  ];

  if (roles.includes('car_owner')) {
    items.push({ key: 'cars', href: `/${locale}/app?section=cars`, labelKey: 'cars' });
  }
  if (roles.includes('driver') || hasDriverProfile) {
    items.push({
      key: 'driver-profile',
      href: `/${locale}/app/driver-profile`,
      labelKey: 'driverProfile',
    });
  }
  if (hasTaxiProfile) {
    items.push({ key: 'taxi', href: `/${locale}/app/taxi`, labelKey: 'myTaxi' });
  }

  items.push(
    { key: 'favorites', href: `/${locale}/app/favorites`, labelKey: 'overview', label: 'favorites' },
    { key: 'settings', href: `/${locale}/app/settings`, labelKey: 'settings' },
  );

  return items;
}

const linkClass = (active: boolean) =>
  `shrink-0 rounded-lg px-3 py-1.5 text-[13px] font-semibold transition-colors ${
    active ? 'bg-ink text-white' : 'text-foreground/70 hover:bg-muted hover:text-ink'
  }`;

export function DashboardNav({ locale, roles, hasTaxiProfile, hasDriverProfile, active }: DashboardNavProps) {
  const t = useTranslations('web.app.nav');
  const tNav = useTranslations('web.nav');
  const items = buildNavItems(locale, roles, hasTaxiProfile, hasDriverProfile);

  if (items.length === 0) return null;

  return (
    <div className="border-b border-border bg-background">
      <nav className="mx-auto flex max-w-6xl gap-1 overflow-x-auto px-4 py-2.5 sm:px-6" aria-label="Dashboard navigation">
        {items.map((item) => (
          <Link key={item.key} href={item.href} className={linkClass(active === item.key || (item.key === 'cars' && active.startsWith('cars')))}>
            {item.label === 'favorites' ? tNav('favorites') : t(item.labelKey)}
          </Link>
        ))}
      </nav>
    </div>
  );
}

export function parseCarListingFilter(filter: string | null): CarListingFilter {
  if (filter === 'active' || filter === 'inactive' || filter === 'booked') return filter;
  return 'all';
}

export function resolveDashboardNavKey(
  pathname: string,
  section: string | null,
  filter: string | null,
  fallback: DashboardNavKey = 'bookings',
): DashboardNavKey {
  if (pathname.includes('/app/settings')) return 'settings';
  if (pathname.includes('/app/favorites')) return 'favorites';
  if (pathname.includes('/app/taxi')) return 'taxi';
  if (pathname.includes('/app/driver-profile')) return 'driver-profile';
  if (section === 'overview' || (!section && pathname.match(/\/app\/?$/))) return 'overview';
  if (section === 'bookings') return 'bookings';
  if (section === 'cars') {
    const f = parseCarListingFilter(filter);
    if (f === 'active') return 'cars-active';
    if (f === 'inactive') return 'cars-inactive';
    if (f === 'booked') return 'cars-booked';
    return 'cars';
  }
  if (pathname.match(/\/app\/?$/)) return 'overview';
  return fallback;
}

export function filterOwnerCars(cars: OwnerCar[], filter: CarListingFilter): OwnerCar[] {
  if (filter === 'all') return cars;
  if (filter === 'active') return cars.filter((car) => car.status === 'active');
  if (filter === 'inactive') {
    return cars.filter((car) => car.status === 'inactive' || car.status === 'paused');
  }
  if (filter === 'booked') return cars.filter((car) => car.status === 'booked');
  return cars;
}
