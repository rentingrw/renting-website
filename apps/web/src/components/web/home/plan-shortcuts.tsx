'use client';

import { CarTaxiFront, Mountain, PlaneLanding, Settings2, UserRound, Users } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

type PlanId = 'airport' | 'upcountry' | 'group' | 'automatic' | 'driver' | 'taxi';

/** Each plan opens a listing page with the matching filter already applied. */
const PLANS: { id: PlanId; icon: typeof Users; path: string; tone: 'ink' | 'sun' | 'paper' }[] = [
  { id: 'airport', icon: PlaneLanding, path: 'airport', tone: 'ink' },
  { id: 'upcountry', icon: Mountain, path: 'cars?vehicleType=suv', tone: 'paper' },
  { id: 'group', icon: Users, path: 'cars?seatsMin=7', tone: 'paper' },
  { id: 'automatic', icon: Settings2, path: 'cars?transmission=Automatic', tone: 'paper' },
  { id: 'driver', icon: UserRound, path: 'drivers', tone: 'paper' },
  { id: 'taxi', icon: CarTaxiFront, path: 'taxi-drivers', tone: 'sun' },
];

const DOT = {
  ink: 'border-ink bg-ink text-sun',
  sun: 'border-sun bg-sun text-ink',
  paper: 'border-ink/15 bg-background text-ink group-hover:border-ink group-hover:bg-ink group-hover:text-sun',
} as const;

export function PlanShortcuts({ locale }: { locale: string }) {
  const t = useTranslations('web.home');

  return (
    <div>
      <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">{t('plansTitle')}</h2>
      <p className="mt-1 text-sm font-medium text-muted-foreground">{t('plansSubtitle')}</p>

      <ol className="relative mt-5 md:mt-8">
        <span aria-hidden className="absolute bottom-6 left-[1.125rem] top-6 w-px bg-ink/15 md:hidden" />
        <span aria-hidden className="absolute left-[8.333%] right-[8.333%] top-[1.125rem] hidden h-px bg-ink/15 md:block" />

        <div className="flex flex-col md:grid md:grid-cols-6">
          {PLANS.map(({ id, icon: Icon, path, tone }) => (
            <li key={id} className="list-none">
              <Link
                href={`/${locale}/${path}`}
                className="group flex items-center gap-4 rounded-xl py-2.5 md:flex-col md:gap-0 md:px-1 md:py-0 md:text-center"
              >
                <span
                  className={`relative z-10 flex h-9 w-9 shrink-0 items-center justify-center rounded-full border transition-colors ${DOT[tone]}`}
                >
                  <Icon className="h-4 w-4" strokeWidth={2.25} />
                </span>
                <span className="min-w-0 md:mt-4">
                  <span className="block text-sm font-semibold leading-tight text-ink underline decoration-transparent decoration-2 underline-offset-4 transition group-hover:decoration-sun">
                    {t(`plans.${id}.title`)}
                  </span>
                  <span className="mt-0.5 block text-xs font-medium text-muted-foreground">{t(`plans.${id}.hint`)}</span>
                </span>
              </Link>
            </li>
          ))}
        </div>
      </ol>
    </div>
  );
}
