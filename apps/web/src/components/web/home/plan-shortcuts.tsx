'use client';

import { CarTaxiFront, Mountain, Phone, PlaneLanding, Settings2, UserRound, Users } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

import { SITE_PHONE_DISPLAY, SITE_PHONE_TEL, SITE_WHATSAPP_URL } from '@/lib/site-contact';

type PlanId = 'airport' | 'upcountry' | 'group' | 'automatic' | 'driver' | 'taxi';

/** Each plan opens the page that actually matches the label. */
const PLANS: { id: PlanId; icon: typeof Users; path: string }[] = [
  { id: 'airport', icon: PlaneLanding, path: 'airport' },
  { id: 'upcountry', icon: Mountain, path: 'cars?vehicleType=suv' },
  { id: 'group', icon: Users, path: 'cars?seatsMin=7' },
  { id: 'automatic', icon: Settings2, path: 'cars?transmission=Automatic' },
  { id: 'driver', icon: UserRound, path: 'drivers' },
  { id: 'taxi', icon: CarTaxiFront, path: 'taxi-drivers?available=1' },
];

export function PlanShortcuts({ locale }: { locale: string }) {
  const t = useTranslations('web.home');

  return (
    <div>
      <h2 className="font-display text-xl font-bold tracking-tight text-ink sm:text-2xl">{t('plansTitle')}</h2>
      <p className="mt-1 text-sm font-medium text-muted-foreground">{t('plansSubtitle')}</p>

      <ul className="mt-6 grid w-full grid-cols-6 gap-2 sm:gap-4">
        {PLANS.map(({ id, icon: Icon, path }) => (
          <li key={id} className="min-w-0">
            <Link href={`/${locale}/${path}`} className="group flex flex-col items-center text-center">
              <span className="flex aspect-square w-full max-w-[6.75rem] items-center justify-center rounded-full border-[3px] border-hill bg-card text-hill shadow-[0_0_0_7px_rgba(47,143,91,0.14)] transition duration-300 group-hover:-translate-y-0.5 group-hover:bg-hill group-hover:text-white group-hover:shadow-[0_0_0_7px_rgba(47,143,91,0.28)]">
                <Icon className="h-6 w-6 sm:h-7 sm:w-7" strokeWidth={2.1} />
              </span>
              <span className="mt-3 text-[11px] font-semibold leading-tight text-ink sm:text-sm">{t(`plans.${id}.title`)}</span>
              <span className="mt-1 text-[10px] font-medium leading-snug text-muted-foreground sm:text-xs">{t(`plans.${id}.hint`)}</span>
            </Link>
          </li>
        ))}
      </ul>

      <div className="mt-8 flex flex-col gap-3 border-t border-border/80 pt-5 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm font-semibold text-ink sm:text-base">{t('planHelpTitle')}</p>
        <div className="flex flex-wrap gap-2">
          <a
            href={`${SITE_WHATSAPP_URL}?text=${encodeURIComponent(t('planHelpMessage'))}`}
            target="_blank"
            rel="noreferrer"
            className="inline-flex items-center gap-2 rounded-full bg-hill px-4 py-2 text-sm font-bold text-white transition hover:brightness-110"
          >
            <WhatsAppIcon className="h-4 w-4" />
            {t('planHelpWhatsapp')}
          </a>
          <a
            href={SITE_PHONE_TEL}
            className="inline-flex items-center gap-2 rounded-full border-[3px] border-hill bg-card px-4 py-2 text-sm font-bold text-hill transition hover:bg-hill hover:text-white"
          >
            <Phone className="h-4 w-4" strokeWidth={2.25} />
            {SITE_PHONE_DISPLAY}
          </a>
        </div>
      </div>
    </div>
  );
}

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.33.16 11.89c0 2.1.55 4.14 1.59 5.95L0 24l6.3-1.65a11.9 11.9 0 0 0 5.76 1.47h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.16-3.45-8.44zM12.07 21.8h-.01a9.88 9.88 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.64-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.89 9.88zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.04-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z" />
    </svg>
  );
}
