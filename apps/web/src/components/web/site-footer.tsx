'use client';

import type { ReactNode } from 'react';

import {
  SITE_ADMIN_URL,
  SITE_EMAIL,
  SITE_INSTAGRAM_URL,
  SITE_TIKTOK_URL,
  SITE_PHONE_DISPLAY,
  SITE_PHONE_TEL,
  SITE_WHATSAPP_URL,
} from '@/lib/site-contact';
import { RWANDA_MAJOR_CITIES } from '@/lib/rwanda-cities';
import { Clock, Instagram, Mail, Phone } from 'lucide-react';
import Link from 'next/link';
import { useTranslations } from 'next-intl';

type SiteFooterProps = {
  locale: string;
};

function WhatsAppIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M20.52 3.48A11.86 11.86 0 0 0 12.06 0C5.5 0 .16 5.33.16 11.89c0 2.1.55 4.14 1.59 5.95L0 24l6.3-1.65a11.9 11.9 0 0 0 5.76 1.47h.01c6.56 0 11.9-5.34 11.9-11.9 0-3.18-1.24-6.16-3.45-8.44zM12.07 21.8h-.01a9.88 9.88 0 0 1-5.03-1.38l-.36-.21-3.74.98 1-3.64-.24-.37a9.86 9.86 0 0 1-1.51-5.26c0-5.45 4.44-9.89 9.9-9.89 2.64 0 5.12 1.03 6.99 2.9a9.82 9.82 0 0 1 2.89 6.99c0 5.45-4.44 9.88-9.89 9.88zm5.42-7.4c-.3-.15-1.76-.87-2.03-.97-.27-.1-.47-.15-.67.15-.2.3-.77.96-.94 1.16-.17.2-.35.22-.64.07-.3-.15-1.25-.46-2.38-1.47-.88-.78-1.47-1.75-1.64-2.04-.17-.3-.02-.46.13-.6.13-.14.3-.35.45-.52.15-.17.2-.3.3-.5.1-.2.05-.37-.02-.52-.08-.15-.67-1.61-.92-2.2-.24-.58-.49-.5-.67-.51h-.57c-.2 0-.52.07-.79.37-.27.3-1.04 1.02-1.04 2.48s1.07 2.88 1.22 3.08c.15.2 2.1 3.2 5.08 4.49.71.31 1.26.49 1.69.63.71.23 1.36.2 1.87.12.57-.08 1.76-.72 2.01-1.41.25-.7.25-1.29.17-1.41-.07-.13-.27-.2-.57-.35z" />
    </svg>
  );
}

function TikTokIcon({ className }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} fill="currentColor" aria-hidden>
      <path d="M16.6 5.82h2.37l-.01 3.34a4.77 4.77 0 0 1 3.83 3.62v2.52a8.29 8.29 0 0 1-3.82-1.19v7.12a6.76 6.76 0 1 1-6.77-6.77c.38 0 .75.03 1.11.09v2.58a4.2 4.2 0 0 0-1.11-.16 4.18 4.18 0 1 0 4.18 4.18V2h2.4a6.73 6.73 0 0 0 2.81 3.82Z" />
    </svg>
  );
}

function FooterLink({ href, children }: { href: string; children: ReactNode }) {
  return (
    <Link href={href} className="font-medium text-white/75 transition hover:text-white">
      {children}
    </Link>
  );
}

function FooterColumn({ title, children, className = '' }: { title: string; children: ReactNode; className?: string }) {
  return (
    <div className={className}>
      <h3 className="text-xs font-semibold text-white">{title}</h3>
      <ul className="mt-3 space-y-2 text-sm">{children}</ul>
    </div>
  );
}

export function SiteFooter({ locale }: SiteFooterProps) {
  const t = useTranslations('web');
  const f = useTranslations('web.footer');

  return (
    <footer className="bg-ink text-white">
      <div className="mx-auto max-w-7xl px-4 py-10 sm:px-6 sm:py-12">
        <div className="flex items-center gap-3">
          <img src="/logo.png" alt="" className="h-9 w-9 shrink-0" />
          <div>
            <p className="text-lg font-bold tracking-tight">
              Renting<span className="text-sun">.rw</span>
            </p>
            <p className="text-sm text-white/60">{f('tagline')}</p>
          </div>
        </div>

        <div className="mt-8 grid grid-cols-2 gap-x-6 gap-y-8 sm:grid-cols-2 lg:grid-cols-4">
          <FooterColumn title={f('about')}>
            <li>
              <FooterLink href={`/${locale}/about`}>{t('nav.about')}</FooterLink>
            </li>
            <li>
              <FooterLink href={`/${locale}/how-it-works`}>{t('nav.whyRenting')}</FooterLink>
            </li>
            <li>
              <FooterLink href={`/${locale}/faq`}>{f('faq')}</FooterLink>
            </li>
            <li>
              <FooterLink href={`/${locale}/safety`}>{f('safety')}</FooterLink>
            </li>
            <li>
              <FooterLink href={`/${locale}/careers`}>{t('nav.careers')}</FooterLink>
            </li>
          </FooterColumn>

          <FooterColumn title={f('platform')}>
            <li>
              <FooterLink href={`/${locale}/cars`}>{t('nav.cars')}</FooterLink>
            </li>
            <li>
              <FooterLink href={`/${locale}/drivers`}>{t('nav.drivers')}</FooterLink>
            </li>
            <li>
              <FooterLink href={`/${locale}/taxi-drivers`}>{t('nav.taxi')}</FooterLink>
            </li>
            <li>
              <FooterLink href={`/${locale}/airport`}>{t('nav.airport')}</FooterLink>
            </li>
            <li>
              <FooterLink href={`/${locale}/list-your-car`}>{t('nav.becomeHoster')}</FooterLink>
            </li>
            <li>
              <FooterLink href={`/${locale}/corporate`}>{f('corporate')}</FooterLink>
            </li>
          </FooterColumn>

          <div className="col-span-2 lg:col-span-1">
            <h3 className="text-xs font-semibold text-white">{f('locations')}</h3>
            <div className="mt-3 flex flex-wrap gap-x-3 gap-y-1.5">
              {RWANDA_MAJOR_CITIES.map((city) => (
                <Link
                  key={city}
                  href={`/${locale}/search?location=${encodeURIComponent(city)}`}
                  className="text-sm text-white/70 transition hover:text-white"
                >
                  {city}
                </Link>
              ))}
            </div>
          </div>

          <FooterColumn title={f('contact')} className="col-span-2 lg:col-span-1">
            <li>
              <a href={SITE_PHONE_TEL} className="inline-flex items-center gap-2 text-white/75 transition hover:text-white">
                <Phone className="h-3.5 w-3.5 text-sun" />
                {SITE_PHONE_DISPLAY}
              </a>
            </li>
            <li>
              <a
                href={SITE_WHATSAPP_URL}
                target="_blank"
                rel="noreferrer"
                className="inline-flex items-center gap-2 text-white/75 transition hover:text-white"
              >
                <WhatsAppIcon className="h-3.5 w-3.5 text-sun" />
                WhatsApp
              </a>
            </li>
            <li>
              <a
                href={`mailto:${SITE_EMAIL}`}
                className="inline-flex items-center gap-2 break-all text-white/75 transition hover:text-white"
              >
                <Mail className="h-3.5 w-3.5 shrink-0 text-sun" />
                {SITE_EMAIL}
              </a>
            </li>
            <li className="flex items-center gap-2 text-white/75">
              <Clock className="h-3.5 w-3.5 text-sun" aria-hidden />
              {f('support247')}
            </li>
          </FooterColumn>
        </div>

        <div className="mt-8 flex flex-col items-start justify-between gap-4 border-t border-white/10 pt-5 sm:flex-row sm:items-center">
          <p className="text-xs text-white/55">
            &copy; {new Date().getFullYear()} Renting.rw · {f('rights')}
          </p>
          <div className="flex flex-wrap items-center justify-center gap-3">
            <a
              href={SITE_INSTAGRAM_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="Instagram"
              className="rounded-full border border-white/15 p-2 text-white/70 transition hover:border-sun hover:text-sun"
            >
              <Instagram className="h-4 w-4" />
            </a>
            <a
              href={SITE_TIKTOK_URL}
              target="_blank"
              rel="noreferrer"
              aria-label="TikTok"
              className="rounded-full border border-white/15 p-2 text-white/70 transition hover:border-sun hover:text-sun"
            >
              <TikTokIcon className="h-4 w-4" />
            </a>
            <Link href={`/${locale}/privacy`} className="px-1 text-xs text-white/60 hover:text-white">
              {f('privacy')}
            </Link>
            <Link href={`/${locale}/terms`} className="px-1 text-xs text-white/60 hover:text-white">
              {f('terms')}
            </Link>
            <a
              href={SITE_ADMIN_URL}
              target="_blank"
              rel="noreferrer"
              className="px-1 text-xs text-white/60 hover:text-white"
            >
              {f('admin')}
            </a>
          </div>
        </div>
      </div>
    </footer>
  );
}
