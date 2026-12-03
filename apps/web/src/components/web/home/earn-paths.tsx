'use client';

import { ArrowUpRight, Car, CarTaxiFront, UserRound } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

/** The headline names a car or driving, so each way to join is its own path. */
const PATHS = [
  { id: 'car', href: 'list-your-car', icon: Car, title: 'earnCarTitle', hint: 'earnCarHint' },
  { id: 'driver', href: 'drive-with-us', icon: UserRound, title: 'earnDriverTitle', hint: 'earnDriverHint' },
  { id: 'taxi', href: 'onboard/taxi', icon: CarTaxiFront, title: 'earnTaxiTitle', hint: 'earnTaxiHint' },
] as const;

export function EarnPaths({ locale }: { locale: string }) {
  const t = useTranslations('web.home');

  return (
    <section className="mx-auto w-full max-w-7xl px-4 pb-4 pt-12 sm:px-6 sm:pt-16">
      <h2 className="max-w-xl font-display text-2xl font-bold tracking-tight text-ink sm:text-[1.7rem]">
        {t('earnTitle')}
      </h2>
      <p className="mt-2 max-w-md text-sm text-muted-foreground">{t('earnSubtitle')}</p>
      <ul className="mt-6 grid gap-3 sm:grid-cols-3">
        {PATHS.map(({ id, href, icon: Icon, title, hint }) => (
          <li key={id}>
            <Link
              href={`/${locale}/${href}`}
              className="group flex h-full items-center gap-4 rounded-2xl border border-border bg-card px-4 py-4 transition hover:border-ink/30 hover:shadow-soft-sm"
            >
              <span className="flex h-10 w-10 shrink-0 items-center justify-center rounded-xl bg-secondary text-ink transition group-hover:bg-ink group-hover:text-sun">
                <Icon className="h-5 w-5" strokeWidth={2.25} />
              </span>
              <span className="min-w-0 flex-1">
                <span className="block text-sm font-semibold text-ink">{t(title)}</span>
                <span className="mt-0.5 block text-xs text-muted-foreground">{t(hint)}</span>
              </span>
              <ArrowUpRight
                className="h-4 w-4 shrink-0 text-foreground/30 transition group-hover:-translate-y-0.5 group-hover:translate-x-0.5 group-hover:text-ink"
                strokeWidth={2.5}
              />
            </Link>
          </li>
        ))}
      </ul>
    </section>
  );
}
