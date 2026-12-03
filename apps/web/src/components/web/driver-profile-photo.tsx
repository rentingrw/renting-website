'use client';

import { UserRound } from 'lucide-react';
import { useTranslations } from 'next-intl';
import { useState } from 'react';

import { InitialsAvatar, initialsFromName } from '@/components/web/initials-avatar';
import { MediaImage } from '@/components/web/media-image';
import { VerifiedPhotoMark } from '@/components/web/verified-badge';

type DriverProfilePhotoProps = {
  name: string;
  photoUrl?: string | null;
  /** Full-bleed listing card top vs. detail hero tile */
  variant: 'card' | 'hero';
  verified?: boolean;
  className?: string;
};

export function DriverProfilePhoto({
  name,
  photoUrl,
  variant,
  verified = false,
  className = '',
}: DriverProfilePhotoProps) {
  const t = useTranslations('web.listing');
  // Some profile photos come from sign-in providers and can stop loading; fall back to the initials.
  const [failedUrl, setFailedUrl] = useState<string | null>(null);

  if (variant === 'card') {
    return (
      <div className={`relative w-full overflow-hidden bg-[#e3ece5] ${className}`}>
        {photoUrl && failedUrl !== photoUrl ? (
          <MediaImage
            src={photoUrl}
            alt={name}
            fill
            sizes="(max-width:640px) 80vw, 320px"
            onError={() => setFailedUrl(photoUrl)}
            className="object-cover object-[center_22%] transition duration-500 group-hover/card:scale-[1.03]"
          />
        ) : (
          <div className="monogram-panel flex h-full items-center justify-center" aria-hidden>
            <span className="font-display text-[clamp(1.5rem,32cqh,2.5rem)] font-bold leading-none tracking-tight text-ink/30">
              {initialsFromName(name)}
            </span>
          </div>
        )}
        <span className="absolute left-3 top-3 inline-flex items-center gap-1 rounded-full bg-sun px-2.5 py-1 text-[10px] font-black uppercase tracking-wide text-ink shadow-sm">
          <UserRound className="h-3 w-3" strokeWidth={2.5} />
          {t('viewDriverProfile')}
        </span>
        {verified ? <VerifiedPhotoMark label={t('verified')} className="left-3 bottom-3" /> : null}
      </div>
    );
  }

  return (
    <div className={`relative shrink-0 rounded-2xl bg-sky-50/80 p-1.5 ${className}`}>
      <div className="relative aspect-[4/5] w-20 overflow-hidden rounded-xl bg-brand-soft sm:w-24">
        {photoUrl ? (
          <MediaImage src={photoUrl} alt="" fill sizes="96px" className="object-cover" />
        ) : (
          <div className="flex h-full items-center justify-center">
            <InitialsAvatar name={name} src={null} size={64} shape="portrait" className="!border-brand/15" />
          </div>
        )}
        {verified ? <VerifiedPhotoMark label={t('verified')} /> : null}
      </div>
    </div>
  );
}