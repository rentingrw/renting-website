'use client';

import Link from 'next/link';
import { useParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';
import {
  AlertCircle,
  BarChart3,
  CheckCircle2,
  LayoutDashboard,
  Megaphone,
  Plus,
  RefreshCw,
  Trash2,
  Users,
  XCircle,
} from 'lucide-react';

import {
  dismissDispute,
  getAdminAnalytics,
  getAdminOverview,
  resolveDispute,
  listAdminBanners,
  createAdminBanner,
  updateAdminBanner,
  deleteAdminBanner,
  listDriverOverview,
  type AdminAnalytics,
  type AdminOverview,
  type SiteBannerItem,
  type DriverOverviewItem,
  type Paginated,
} from '@/lib/api';
import { AdminAnalyticsPanels } from '@/components/admin/admin-analytics-panels';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import {
  adminBtnGhost,
  adminBtnPrimary,
  adminError,
  adminPage,
  adminPanel,
  adminPanelHeader,
  adminTabActive,
  adminTabIdle,
  adminTabs,
  adminTableHead,
} from '@/components/admin/admin-ui';
import { useAuthToken } from '@/lib/use-auth-token';
import { Skeleton, TableRowSkeleton } from '@/components/ui/skeleton';

const AUTH_ERROR_MSG = 'Session not ready. Please refresh the page or sign out and sign in again.';

type Tab = 'overview' | 'analytics' | 'banners' | 'drivers';

const EMPTY_BANNER_FORM = { message: '', ctaText: '', ctaUrl: '', isActive: true };

export default function AdminHomePage() {
  const params = useParams<{ locale?: string }>();
  const locale = params.locale ?? 'en';
  const { fetchToken, isLoaded, isSignedIn } = useAuthToken();
  const [tab, setTab] = useState<Tab>('overview');
  const [overview, setOverview] = useState<AdminOverview | null>(null);
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [analyticsError, setAnalyticsError] = useState<string | null>(null);
  const [isLoadingOverview, setIsLoadingOverview] = useState(true);
  const [isLoadingAnalytics, setIsLoadingAnalytics] = useState(true);
  const [actingId, setActingId] = useState<string | null>(null);

  // Banner state
  const [banners, setBanners] = useState<SiteBannerItem[]>([]);
  const [bannerLoading, setBannerLoading] = useState(false);
  const [bannerError, setBannerError] = useState<string | null>(null);
  const [bannerForm, setBannerForm] = useState(EMPTY_BANNER_FORM);
  const [editingBannerId, setEditingBannerId] = useState<string | null>(null);
  const [bannerSaving, setBannerSaving] = useState(false);

  // Drivers state
  const [driversData, setDriversData] = useState<Paginated<DriverOverviewItem> | null>(null);
  const [driversLoading, setDriversLoading] = useState(false);
  const [driversError, setDriversError] = useState<string | null>(null);
  const [driversSearch, setDriversSearch] = useState('');
  const loadOverview = useCallback(async () => {
    if (!isLoaded || !isSignedIn) {
      if (isLoaded) setIsLoadingOverview(false);
      return;
    }
    setIsLoadingOverview(true);
    setError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error(AUTH_ERROR_MSG);
      setOverview(await getAdminOverview(token));
    } catch (loadError) {
      setError(
        loadError instanceof Error ? loadError.message : 'Failed to load dashboard overview.',
      );
    } finally {
      setIsLoadingOverview(false);
    }
  }, [fetchToken, isLoaded, isSignedIn]);

  const loadAnalytics = useCallback(async () => {
    if (!isLoaded || !isSignedIn) {
      if (isLoaded) setIsLoadingAnalytics(false);
      return;
    }
    setIsLoadingAnalytics(true);
    setAnalyticsError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error(AUTH_ERROR_MSG);
      setAnalytics(await getAdminAnalytics(token));
    } catch (loadError) {
      setAnalyticsError(
        loadError instanceof Error ? loadError.message : 'Failed to load analytics.',
      );
      setAnalytics(null);
    } finally {
      setIsLoadingAnalytics(false);
    }
  }, [fetchToken, isLoaded, isSignedIn]);

  const loadData = useCallback(async () => {
    await Promise.all([loadOverview(), loadAnalytics()]);
  }, [loadOverview, loadAnalytics]);

  useEffect(() => {
    void loadData();
  }, [loadData]);

  const loadBanners = useCallback(async () => {
    if (!isLoaded || !isSignedIn) {
      if (isLoaded) setBannerLoading(false);
      return;
    }
    setBannerLoading(true);
    setBannerError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error(AUTH_ERROR_MSG);
      const data = await listAdminBanners(token);
      setBanners(data);
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to load banners.');
    } finally {
      setBannerLoading(false);
    }
  }, [fetchToken, isLoaded, isSignedIn]);

  useEffect(() => {
    if (tab === 'banners') void loadBanners();
  }, [tab, loadBanners]);

  const loadDrivers = useCallback(
    async (search?: string) => {
      if (!isLoaded || !isSignedIn) {
        if (isLoaded) setDriversLoading(false);
        return;
      }
      setDriversLoading(true);
      setDriversError(null);
      try {
        const token = await fetchToken();
        if (!token) throw new Error(AUTH_ERROR_MSG);
        const data = await listDriverOverview(token, 1, 30, search);
        setDriversData(data);
      } catch (err) {
        setDriversError(err instanceof Error ? err.message : 'Failed to load drivers.');
      } finally {
        setDriversLoading(false);
      }
    },
    [fetchToken, isLoaded, isSignedIn],
  );

  useEffect(() => {
    if (tab === 'drivers') void loadDrivers(driversSearch);
  }, [tab]); // eslint-disable-line react-hooks/exhaustive-deps

  async function handleSaveBanner() {
    setBannerSaving(true);
    setBannerError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error(AUTH_ERROR_MSG);
      const payload = {
        message: bannerForm.message.trim(),
        ctaText: bannerForm.ctaText.trim() || undefined,
        ctaUrl: bannerForm.ctaUrl.trim() || undefined,
        isActive: bannerForm.isActive,
      };
      if (editingBannerId) {
        await updateAdminBanner(token, editingBannerId, payload);
      } else {
        await createAdminBanner(token, payload);
      }
      setBannerForm(EMPTY_BANNER_FORM);
      setEditingBannerId(null);
      await loadBanners();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to save banner.');
    } finally {
      setBannerSaving(false);
    }
  }

  async function handleDeleteBanner(id: string) {
    if (!confirm('Delete this banner?')) return;
    try {
      const token = await fetchToken();
      if (!token) throw new Error(AUTH_ERROR_MSG);
      await deleteAdminBanner(token, id);
      await loadBanners();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to delete banner.');
    }
  }

  async function handleToggleBannerActive(banner: SiteBannerItem) {
    try {
      const token = await fetchToken();
      if (!token) throw new Error(AUTH_ERROR_MSG);
      await updateAdminBanner(token, banner.id, { isActive: !banner.isActive });
      await loadBanners();
    } catch (err) {
      setBannerError(err instanceof Error ? err.message : 'Failed to update banner.');
    }
  }

  function startEditBanner(banner: SiteBannerItem) {
    setEditingBannerId(banner.id);
    setBannerForm({
      message: banner.message,
      ctaText: banner.ctaText ?? '',
      ctaUrl: banner.ctaUrl ?? '',
      isActive: banner.isActive,
    });
  }

  const handleResolve = async (disputeId: string) => {
    setActingId(disputeId);
    setError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error(AUTH_ERROR_MSG);
      await resolveDispute(token, disputeId, {
        bookingOutcome: 'cancelled_admin',
        resolutionNote: 'Resolved by admin from dashboard quick action.',
      });
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to resolve dispute.');
    } finally {
      setActingId(null);
    }
  };

  const handleDismiss = async (disputeId: string) => {
    setActingId(disputeId);
    setError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error(AUTH_ERROR_MSG);
      await dismissDispute(token, disputeId, 'Dismissed by admin from dashboard quick action.');
      await loadData();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to dismiss dispute.');
    } finally {
      setActingId(null);
    }
  };

  return (
    <main className={adminPage}>
      <AdminPageHeader
        title="Dashboard"
        description="Cars, drivers, taxi, airport transfers, bookings, and careers"
        actions={
          <button
            type="button"
            onClick={() => void loadData()}
            disabled={isLoadingOverview || isLoadingAnalytics}
            className={`${adminBtnGhost} !px-4 !py-2`}
          >
            <RefreshCw
              className={`h-4 w-4 ${isLoadingOverview || isLoadingAnalytics ? 'animate-spin' : ''}`}
            />
            Refresh
          </button>
        }
      />

      {error ? (
        <div className={adminError}>
          <AlertCircle className="h-4 w-4 shrink-0" />
          <span className="flex-1">{error}</span>
          <button type="button" onClick={() => void loadData()} className="font-bold underline">
            Retry
          </button>
        </div>
      ) : null}

      <div className={adminTabs}>
        {(
          [
            { id: 'overview', label: 'Overview', icon: LayoutDashboard },
            { id: 'analytics', label: 'Analytics', icon: BarChart3 },
            { id: 'banners', label: 'Banners', icon: Megaphone },
            { id: 'drivers', label: 'Drivers', icon: Users },
          ] as const
        ).map(({ id, label, icon: Icon }) => (
          <button
            key={id}
            type="button"
            onClick={() => setTab(id)}
            className={`flex items-center gap-2 rounded-full px-4 py-1.5 text-sm font-bold transition ${
              tab === id ? adminTabActive : adminTabIdle
            }`}
          >
            <Icon className="h-3.5 w-3.5" />
            {label}
          </button>
        ))}
      </div>

      {tab === 'overview' && (
        <>
          {(overview?.metrics.pendingDeskBookings ?? 0) > 0 ? (
            <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-sun/40 bg-[#fbf4e0] px-4 py-3">
              <div>
                <p className="text-sm font-semibold text-ink">Booking desk waiting</p>
                <p className="text-sm font-medium text-muted-foreground">
                  {overview?.metrics.pendingDeskCarBookings ?? 0} car
                  {' · '}
                  {overview?.metrics.pendingDeskDriverBookings ?? 0} driver
                  {' — '}
                  Desk requests need a call to the provider.
                </p>
              </div>
              <Link href={`/${locale}/bookings?status=pending`} className={adminBtnPrimary}>
                Open booking desk
              </Link>
            </div>
          ) : null}

          <div className="admin-panel grid grid-cols-2 gap-px bg-border lg:grid-cols-4">
            <StatusStop
              href={`/${locale}/users`}
              label="Total users"
              value={overview?.metrics.totalUsers ?? 0}
              hint={roleSummary(overview?.metrics.usersByRole)}
              loading={isLoadingOverview}
            />
            <StatusStop
              href={`/${locale}/bookings`}
              label="Active bookings today"
              value={overview?.metrics.activeBookingsToday ?? 0}
              loading={isLoadingOverview}
            />
            <StatusStop
              href={`/${locale}/bookings?status=pending`}
              label="Pending desk requests"
              value={overview?.metrics.pendingDeskBookings ?? 0}
              hint={`Cars ${overview?.metrics.pendingDeskCarBookings ?? 0} · Drivers ${overview?.metrics.pendingDeskDriverBookings ?? 0}`}
              loading={isLoadingOverview}
              warn={(overview?.metrics.pendingDeskBookings ?? 0) > 0}
            />
            <StatusStop
              href={`/${locale}/complaints`}
              label="Open complaints"
              value={overview?.metrics.openComplaints ?? overview?.metrics.openDisputes ?? 0}
              loading={isLoadingOverview}
              warn={(overview?.metrics.openComplaints ?? overview?.metrics.openDisputes ?? 0) > 0}
            />
          </div>

          {/* Open booking complaints table */}
          <div className="admin-panel">
            <div className={`flex items-center justify-between ${adminPanelHeader}`}>
              <div>
                <h2 className="font-bold text-ink">Open booking complaints</h2>
                <p className="text-xs text-muted-foreground font-medium mt-0.5">
                  Requiring moderation action
                </p>
              </div>
              {(overview?.openDisputes.length ?? 0) > 0 && (
                <span className="rounded border border-border bg-red-500 px-2 py-0.5 text-xs font-bold text-white ">
                  {overview?.openDisputes.length}
                </span>
              )}
            </div>
            <div className="overflow-auto">
              <table className="min-w-full text-left text-sm">
                <thead>
                  <tr className={adminTableHead}>
                    <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                      Priority
                    </th>
                    <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                      Reason
                    </th>
                    <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                      Parties
                    </th>
                    <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                      Booking
                    </th>
                    <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                      Status
                    </th>
                    <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-right">
                      Actions
                    </th>
                  </tr>
                </thead>
                <tbody>
                  {isLoadingOverview ? (
                    Array.from({ length: 3 }).map((_, i) => <TableRowSkeleton key={i} cols={6} />)
                  ) : (overview?.openDisputes.length ?? 0) === 0 ? (
                    <tr>
                      <td colSpan={6} className="px-5 py-10 text-center">
                        <CheckCircle2 className="mx-auto mb-2 h-8 w-8 text-green-500" />
                        <p className="text-sm font-semibold text-muted-foreground">
                          No open booking complaints — all clear!
                        </p>
                      </td>
                    </tr>
                  ) : (
                    overview?.openDisputes.map((dispute) => (
                      <tr
                        key={dispute.id}
                        className="border-t border-border hover:bg-brand-soft transition-colors"
                      >
                        <td className="px-5 py-3">
                          <PriorityBadge priority={dispute.priority} />
                        </td>
                        <td className="px-5 py-3 font-semibold">{dispute.reason}</td>
                        <td className="px-5 py-3 text-muted-foreground">
                          {dispute.openedBy.fullName} <span className="text-xs font-bold">vs</span>{' '}
                          {dispute.againstUser.fullName}
                        </td>
                        <td className="px-5 py-3 text-xs text-muted-foreground capitalize">
                          {dispute.bookingType} ·{' '}
                          <span className="font-mono">{dispute.bookingId?.slice(0, 8)}</span>
                        </td>
                        <td className="px-5 py-3">
                          <span className="rounded border border-border px-2 py-0.5 text-xs font-bold capitalize">
                            {dispute.status.replace('_', ' ')}
                          </span>
                        </td>
                        <td className="px-5 py-3">
                          <div className="flex justify-end gap-2">
                            <button
                              type="button"
                              disabled={actingId === dispute.id}
                              onClick={() => void handleDismiss(dispute.id)}
                              className="flex items-center gap-1 rounded-xl border border-border bg-card px-2.5 py-1 text-xs font-bold disabled:opacity-40"
                            >
                              <XCircle className="h-3 w-3" />
                              Dismiss
                            </button>
                            <button
                              type="button"
                              disabled={actingId === dispute.id}
                              onClick={() => void handleResolve(dispute.id)}
                              className="flex items-center gap-1 rounded border border-border bg-brand px-2.5 py-1 text-xs font-bold text-white hover:bg-brand-hover disabled:opacity-40"
                            >
                              <CheckCircle2 className="h-3 w-3" />
                              Resolve
                            </button>
                          </div>
                        </td>
                      </tr>
                    ))
                  )}
                </tbody>
              </table>
            </div>
          </div>
        </>
      )}

      {tab === 'analytics' && (
        <AnalyticsTab
          analytics={analytics}
          loading={isLoadingAnalytics}
          error={analyticsError}
          onRetry={() => void loadAnalytics()}
        />
      )}

      {tab === 'banners' && (
        <div className="space-y-6">
          {bannerError && (
            <div className="flex items-center gap-3 rounded border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {bannerError}
            </div>
          )}

          {/* Create / Edit form */}
          <div className="admin-panel">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="font-bold text-ink">
                {editingBannerId ? 'Edit Banner' : 'Create Banner'}
              </h2>
              <p className="text-xs text-muted-foreground font-medium mt-0.5">
                This banner appears at the top of the website for all visitors
              </p>
            </div>
            <div className="p-5 space-y-4">
              <div>
                <label className="block text-xs font-medium text-muted-foreground mb-1">
                  Message *
                </label>
                <textarea
                  rows={2}
                  value={bannerForm.message}
                  onChange={(e) => setBannerForm((f) => ({ ...f, message: e.target.value }))}
                  placeholder="e.g. Airport transfers available — rent a car or book a driver"
                  className="w-full rounded border border-border px-3 py-2 text-sm font-semibold text-ink placeholder:font-normal placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-brand/20 resize-none"
                />
              </div>
              <div className="grid gap-4 sm:grid-cols-2">
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    CTA Text
                  </label>
                  <input
                    type="text"
                    value={bannerForm.ctaText}
                    onChange={(e) => setBannerForm((f) => ({ ...f, ctaText: e.target.value }))}
                    placeholder="e.g. Airport transfers"
                    className="w-full rounded-xl border border-border px-3 py-2 text-sm font-semibold text-ink placeholder:font-normal placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
                <div>
                  <label className="block text-xs font-medium text-muted-foreground mb-1">
                    CTA URL
                  </label>
                  <input
                    type="text"
                    value={bannerForm.ctaUrl}
                    onChange={(e) => setBannerForm((f) => ({ ...f, ctaUrl: e.target.value }))}
                    placeholder="e.g. /en/airport"
                    className="w-full rounded-xl border border-border px-3 py-2 text-sm font-semibold text-ink placeholder:font-normal placeholder:text-muted-foreground focus:outline-none focus:ring-2 focus:ring-brand/20"
                  />
                </div>
              </div>
              <div className="flex items-center gap-3">
                <label className="relative inline-flex cursor-pointer items-center">
                  <input
                    type="checkbox"
                    checked={bannerForm.isActive}
                    onChange={(e) => setBannerForm((f) => ({ ...f, isActive: e.target.checked }))}
                    className="sr-only peer"
                  />
                  <div className="h-5 w-9 rounded-full border border-border bg-muted peer-checked:bg-brand transition-colors" />
                  <div className="absolute left-0.5 top-0.5 h-4 w-4 rounded-full border border-border bg-white transition-transform peer-checked:translate-x-4" />
                </label>
                <span className="text-sm font-bold text-ink/80">Active (visible on site)</span>
              </div>
              <div className="flex gap-3">
                <button
                  type="button"
                  onClick={() => void handleSaveBanner()}
                  disabled={bannerSaving || !bannerForm.message.trim()}
                  className="flex items-center gap-2 rounded border border-border bg-brand px-4 py-2 text-sm font-bold text-white hover:bg-brand-hover disabled:opacity-40 transition-all"
                >
                  <Plus className="h-4 w-4" />
                  {bannerSaving ? 'Saving…' : editingBannerId ? 'Update Banner' : 'Create Banner'}
                </button>
                {editingBannerId && (
                  <button
                    type="button"
                    onClick={() => {
                      setEditingBannerId(null);
                      setBannerForm(EMPTY_BANNER_FORM);
                    }}
                    className="rounded-xl border border-border bg-card px-4 py-2 text-sm font-bold hover:bg-brand-soft transition-all"
                  >
                    Cancel
                  </button>
                )}
              </div>
            </div>
          </div>

          {/* Banners list */}
          <div className="admin-panel">
            <div className="border-b border-border px-5 py-3.5 flex items-center justify-between">
              <h2 className="font-bold text-ink">All Banners</h2>
              <button
                type="button"
                onClick={() => void loadBanners()}
                disabled={bannerLoading}
                className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-2.5 py-1.5 text-xs font-bold transition-all"
              >
                <RefreshCw className={`h-3 w-3 ${bannerLoading ? 'animate-spin' : ''}`} />
                Refresh
              </button>
            </div>
            {bannerLoading ? (
              <div className="px-5 py-10 text-center text-sm font-semibold text-muted-foreground">
                Loading…
              </div>
            ) : banners.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <Megaphone className="mx-auto mb-2 h-8 w-8 text-neutral-300" />
                <p className="text-sm font-semibold text-muted-foreground">
                  No banners yet. Create one above.
                </p>
              </div>
            ) : (
              <div className="divide-y divide-border">
                {banners.map((banner) => (
                  <div key={banner.id} className="flex items-start justify-between gap-4 px-5 py-4">
                    <div className="min-w-0 flex-1">
                      <div className="flex items-center gap-2 flex-wrap">
                        <span
                          className={`inline-flex items-center rounded border px-1.5 py-0.5 text-[10px] font-bold uppercase tracking-wider ${
                            banner.isActive
                              ? 'border-hill/40 bg-emerald-50 text-hill'
                              : 'border-border bg-muted text-muted-foreground'
                          }`}
                        >
                          {banner.isActive ? 'Active' : 'Inactive'}
                        </span>
                        <p className="font-bold text-ink truncate">{banner.message}</p>
                      </div>
                      {(banner.ctaText || banner.ctaUrl) && (
                        <p className="mt-1 text-xs text-muted-foreground font-medium">
                          CTA:{' '}
                          {banner.ctaText && <span className="font-bold">{banner.ctaText}</span>}
                          {banner.ctaUrl && <span className="ml-1 text-hill">{banner.ctaUrl}</span>}
                        </p>
                      )}
                    </div>
                    <div className="flex items-center gap-2 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleBannerActive(banner)}
                        className="rounded-xl border border-border bg-card px-2.5 py-1 text-xs font-bold transition-all"
                      >
                        {banner.isActive ? 'Deactivate' : 'Activate'}
                      </button>
                      <button
                        type="button"
                        onClick={() => startEditBanner(banner)}
                        className="rounded-xl border border-border bg-card px-2.5 py-1 text-xs font-bold transition-all"
                      >
                        Edit
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeleteBanner(banner.id)}
                        className="flex items-center gap-1 rounded border border-red-300 px-2.5 py-1 text-xs font-bold text-red-600 hover:bg-red-50 transition-all"
                      >
                        <Trash2 className="h-3 w-3" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        </div>
      )}

      {tab === 'drivers' && (
        <div className="space-y-5">
          {driversError && (
            <div className="flex items-center gap-3 rounded border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700">
              <AlertCircle className="h-4 w-4 shrink-0" />
              {driversError}
            </div>
          )}

          <div className="flex items-center gap-3">
            <input
              type="text"
              placeholder="Search by name or email…"
              value={driversSearch}
              onChange={(e) => setDriversSearch(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter') void loadDrivers(driversSearch);
              }}
              className="flex-1 rounded border border-border px-3 py-2 text-sm font-semibold focus:outline-none focus:border-brand"
            />
            <button
              type="button"
              onClick={() => void loadDrivers(driversSearch)}
              disabled={driversLoading}
              className="flex items-center gap-1.5 rounded-xl border border-border bg-card px-3 py-2 text-sm font-bold transition-all"
            >
              <RefreshCw className={`h-3.5 w-3.5 ${driversLoading ? 'animate-spin' : ''}`} />
              {driversLoading ? 'Loading…' : 'Search'}
            </button>
          </div>

          <div className="admin-panel">
            <div className="border-b border-border px-5 py-3.5">
              <h2 className="font-bold text-ink">All Driver-Role Users</h2>
              <p className="text-xs font-medium text-muted-foreground mt-0.5">
                {driversData
                  ? `${driversData.total} total — ${driversData.items.filter((d) => d.isVisibleInSearch).length} visible in search`
                  : 'Loading…'}
              </p>
            </div>

            {driversLoading ? (
              <div className="px-5 py-10 text-center text-sm font-semibold text-muted-foreground">
                Loading…
              </div>
            ) : !driversData || driversData.items.length === 0 ? (
              <div className="px-5 py-10 text-center">
                <Users className="mx-auto mb-2 h-8 w-8 text-neutral-300" />
                <p className="text-sm font-semibold text-muted-foreground">
                  No driver-role users found.
                </p>
              </div>
            ) : (
              <div className="overflow-x-auto">
                <table className="min-w-full text-left text-sm">
                  <thead className="border-b border-border bg-muted">
                    <tr>
                      {['Name / Email', 'City', 'Profile', 'In search'].map((h) => (
                        <th
                          key={h}
                          className="px-4 py-3 text-[11px] font-semibold uppercase tracking-wide text-muted-foreground"
                        >
                          {h}
                        </th>
                      ))}
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border">
                    {driversData.items.map((driver) => (
                      <tr key={driver.id} className="hover:bg-muted">
                        <td className="px-4 py-3">
                          <p className="font-bold text-ink">{driver.fullName}</p>
                          <p className="text-xs text-muted-foreground">{driver.email}</p>
                        </td>
                        <td className="px-4 py-3 text-xs font-semibold text-muted-foreground">
                          {driver.primaryCity ?? '—'}
                        </td>
                        <td className="px-4 py-3">
                          {driver.hasProfile ? (
                            <span className="rounded border border-hill/40 bg-emerald-50 px-2 py-0.5 text-[10px] font-bold text-hill">
                              Set up
                            </span>
                          ) : (
                            <span className="rounded border border-amber-500 bg-[#fbf4e0] px-2 py-0.5 text-[10px] font-bold text-amber-700">
                              Missing
                            </span>
                          )}
                        </td>
                        <td className="px-4 py-3">
                          {driver.isVisibleInSearch ? (
                            <CheckCircle2 className="h-4 w-4 text-hill" />
                          ) : (
                            <XCircle className="h-4 w-4 text-red-500" />
                          )}
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>
        </div>
      )}
    </main>
  );
}

function PriorityBadge({ priority }: { priority: 'low' | 'medium' | 'high' }) {
  const map = {
    high: 'bg-red-500 text-white border-red-700',
    medium: 'bg-sun text-ink border-amber-600',
    low: 'bg-blue-100 text-blue-900 border-blue-300',
  };
  return (
    <span
      className={`rounded-full px-2 py-0.5 text-[11px] font-semibold capitalize ${map[priority]}`}
    >
      {priority}
    </span>
  );
}

const ROLE_LABEL: Record<string, string> = {
  car_owner: 'owners',
  driver: 'drivers',
  renter: 'renters',
  admin: 'admins',
  taxi: 'taxis',
  taxi_driver: 'taxis',
};

function roleSummary(roles: Array<{ role: string; count: number }> | undefined) {
  if (!roles?.length) return undefined;
  return roles
    .map((role) => `${role.count} ${ROLE_LABEL[role.role] ?? role.role.replaceAll('_', ' ')}`)
    .join(' · ');
}

function StatusStop({
  href,
  label,
  value,
  hint,
  loading,
  warn,
}: {
  href: string;
  label: string;
  value: string | number;
  hint?: string;
  loading: boolean;
  warn?: boolean;
}) {
  return (
    <Link href={href} className="group bg-card px-5 py-4 transition hover:bg-secondary/60">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {label}
      </p>
      <p className={`mt-1 text-2xl font-bold ${warn ? 'text-[#8a6a10]' : 'text-ink'}`}>
        {loading ? <Skeleton className="h-8 w-14" /> : value}
      </p>
      <p className="mt-1 min-h-4 text-xs font-medium text-muted-foreground">
        {loading ? <Skeleton className="h-3 w-28" /> : hint}
      </p>
    </Link>
  );
}

function AnalyticsTab({
  analytics,
  loading,
  error,
  onRetry,
}: {
  analytics: AdminAnalytics | null;
  loading: boolean;
  error: string | null;
  onRetry: () => void;
}) {
  if (loading) {
    return (
      <div className="space-y-4">
        <div className="admin-panel grid grid-cols-2 gap-px bg-border lg:grid-cols-3">
          {[1, 2, 3, 4, 5, 6].map((i) => (
            <div key={i} className="bg-card p-5">
              <Skeleton className="mb-3 h-3 w-24" />
              <Skeleton className="h-7 w-16" />
            </div>
          ))}
        </div>
        <div className="grid gap-4 xl:grid-cols-2">
          {[1, 2, 3, 4].map((i) => (
            <div key={i} className="admin-panel p-5">
              <Skeleton className="mb-4 h-4 w-40" />
              <Skeleton className="h-56 w-full" />
            </div>
          ))}
        </div>
      </div>
    );
  }

  if (error) {
    return (
      <div className={adminError}>
        <AlertCircle className="h-4 w-4 shrink-0" />
        <span className="flex-1">{error}</span>
        <button type="button" onClick={onRetry} className="font-bold underline">
          Retry
        </button>
      </div>
    );
  }

  if (!analytics) {
    return (
      <div className={`${adminPanel} p-6 text-center`}>
        <p className="text-sm font-semibold text-muted-foreground">Analytics did not load.</p>
        <button type="button" onClick={onRetry} className={`${adminBtnGhost} mt-4 !px-4 !py-2`}>
          Load analytics
        </button>
      </div>
    );
  }

  return <AdminAnalyticsPanels analytics={analytics} />;
}
