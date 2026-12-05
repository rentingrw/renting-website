'use client';

import { useAuth } from '@clerk/nextjs';
import Link from 'next/link';
import { useParams, usePathname } from 'next/navigation';
import { useEffect, useState } from 'react';

import { DashboardHeader } from '@/components/web/dashboard-header';
import { DashboardNav, dashboardLeadClass, dashboardShellClass, dashboardTitleClass, resolveDashboardNavKey } from '@/components/web/dashboard-nav';
import { isSupportedLocale, type SupportedLocale } from '@/i18n/routing';
import { MarketplaceVisibilityControl, marketplaceVisibilityFromTaxiStatus } from '@/components/web/marketplace-visibility-control';
import {
  getMe,
  getTaxiDriverMe,
  setTaxiDriverStatus,
  type MeResponse,
  type TaxiDriverMe,
  type TaxiMarketplaceStatus,
} from '@/lib/api';
import { useTranslations } from 'next-intl';

export default function TaxiDashboardPage() {
  const tVis = useTranslations('web.app.marketplaceVisibility');
  const { getToken } = useAuth();
  const params = useParams();
  const pathname = usePathname();
  const rawLocale = Array.isArray(params.locale) ? params.locale[0] : params.locale;
  const locale: SupportedLocale = isSupportedLocale(rawLocale ?? '') ? (rawLocale as SupportedLocale) : 'en';

  const [profile, setProfile] = useState<MeResponse | null>(null);
  const [taxi, setTaxi] = useState<TaxiDriverMe | null>(null);
  const [loading, setLoading] = useState(true);
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<string | null>(null);

  useEffect(() => {
    void (async () => {
      const token = await getToken();
      if (!token) {
        setLoading(false);
        return;
      }
      const [me, taxiProfile] = await Promise.all([getMe(token), getTaxiDriverMe(token)]);
      setProfile(me);
      setTaxi(taxiProfile);
      setLoading(false);
    })();
  }, [getToken]);

  async function changeStatus(next: TaxiMarketplaceStatus) {
    const token = await getToken();
    if (!token || !taxi) return;
    setBusy(true);
    setMsg(null);
    try {
      const updated = await setTaxiDriverStatus(token, next);
      setTaxi(updated);
      setMsg('Status updated.');
    } catch (err) {
      setMsg(err instanceof Error ? err.message : 'Could not update status.');
    } finally {
      setBusy(false);
    }
  }

  const marketplaceStatus = taxi ? marketplaceVisibilityFromTaxiStatus(taxi.status) : null;

  return (
    <div className="min-h-screen bg-background">
      <DashboardHeader locale={locale} />
      {profile ? (
        <DashboardNav
          locale={locale}
          roles={profile.roles}
          hasTaxiProfile={profile.hasTaxiProfile}
          hasDriverProfile={profile.hasDriverProfile}
          active={resolveDashboardNavKey(pathname, null, null, 'taxi')}
        />
      ) : null}

      <main className={`${dashboardShellClass} space-y-6`}>
        <div>
          <h1 className={dashboardTitleClass}>My taxi</h1>
          <p className={dashboardLeadClass}>Control visibility in taxi search.</p>
        </div>

        {loading ? (
          <p className="text-sm text-muted-foreground">Loading…</p>
        ) : !taxi ? (
          <div className="rounded-xl border border-dashed border-border p-6 text-center">
            <p className="text-sm text-muted-foreground">You have not registered as a taxi driver yet.</p>
          </div>
        ) : (
          <>
            <div className="max-w-xl rounded-2xl border border-border/70 bg-white p-4">
              <p className="font-semibold text-foreground">{taxi.fullName}</p>
              <p className="mt-1 text-sm text-muted-foreground">{taxi.workLocationText ?? taxi.city}</p>
              <p className="mt-2 text-xs text-muted-foreground capitalize">Current: {taxi.status.replace(/_/g, ' ')}</p>
            </div>

            {taxi.status === 'pending' || taxi.status === 'rejected' ? (
              <p className="max-w-xl text-sm text-muted-foreground">
                {taxi.status === 'rejected'
                  ? 'An admin did not approve this profile. Edit it to send it back for review. It stays hidden until it is approved.'
                  : 'An admin still needs to approve this profile. It stays hidden from taxi search until then.'}
              </p>
            ) : marketplaceStatus ? (
              <div className="space-y-2">
                <p className="text-xs font-bold uppercase tracking-wide text-muted-foreground">{tVis('sectionTitle')}</p>
                <p className="text-xs text-muted-foreground">{tVis('hint')}</p>
                <MarketplaceVisibilityControl
                  value={marketplaceStatus}
                  disabled={busy}
                  onChange={(next) => void changeStatus(next as TaxiMarketplaceStatus)}
                />
                {msg ? <p className="text-sm text-muted-foreground">{msg}</p> : null}
              </div>
            ) : (
              <p className="text-sm text-muted-foreground">
                Visibility controls appear once an admin approves your taxi profile.
              </p>
            )}

            <div className="flex flex-wrap gap-2">
              <Link
                href={`/${locale}/onboard/taxi`}
                className="rounded-full border border-border bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-muted"
              >
                Edit profile
              </Link>
              {marketplaceStatus && marketplaceStatus !== 'inactive' ? (
                <Link
                  href={`/${locale}/taxi-drivers/${taxi.id}`}
                  className="rounded-full border border-border bg-white px-4 py-2 text-sm font-semibold text-ink hover:bg-muted"
                >
                  View public page
                </Link>
              ) : null}
            </div>
          </>
        )}
      </main>
    </div>
  );
}
