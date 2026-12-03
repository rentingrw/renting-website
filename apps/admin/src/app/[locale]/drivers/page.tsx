'use client';

import { Download, RefreshCw, Trash2, X } from 'lucide-react';
import { useSearchParams } from 'next/navigation';
import { useCallback, useEffect, useState } from 'react';

import {
  approveDriverApplication,
  setDriverVerifiedBadge,
  deleteDriver,
  getAdminDriverDetail,
  listAdminDrivers,
  rejectDriverApplication,
  setAdminDriverMarketplaceStatus,
  type AdminListingMarketplaceStatus,
  type AdminDriverDetail,
  type AdminDriverItem,
  type ListDriversFilters,
} from '@/lib/api';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { adminBtnGhost, adminInput, adminPage, adminSelect } from '@/components/admin/admin-ui';
import { useAuthToken } from '@/lib/use-auth-token';
import { TableRowSkeleton } from '@/components/ui/skeleton';

const APPROVAL_STATUSES = ['pending_approval', 'approved', 'rejected', 'draft'] as const;
const VISIBILITY_OPTIONS: AdminListingMarketplaceStatus[] = ['active', 'inactive', 'booked'];
const STATUS_BADGE: Record<string, string> = {
  pending_approval: 'bg-sun text-ink border-amber-600',
  approved: 'bg-emerald-400 text-ink border-emerald-700',
  rejected: 'bg-red-200 text-red-900 border-red-700',
  draft: 'bg-muted text-ink/80 border-border',
};
const PAGE_SIZE = 20;

function formatRwf(value: number) {
  return new Intl.NumberFormat('en-RW').format(value);
}

function exportDriversCsv(items: AdminDriverItem[]) {
  const headers = [
    'ID',
    'Name',
    'Email',
    'Phone',
    'Category',
    'Experience (yrs)',
    'Daily Rate (RWF)',
    'City',
    'Status',
    'Joined',
  ];
  const rows = items.map((d) => [
    d.id,
    d.user.fullName,
    d.user.email,
    d.user.phone ?? '',
    d.driverCategory,
    String(d.yearsExperience),
    String(d.dailyRateRwf),
    d.primaryCity,
    d.status ?? 'draft',
    new Date(d.createdAt).toISOString(),
  ]);
  const csv = [headers, ...rows]
    .map((r) => r.map((v) => `"${v.replace(/"/g, '""')}"`).join(','))
    .join('\n');
  const blob = new Blob([csv], { type: 'text/csv' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `drivers-${new Date().toISOString().slice(0, 10)}.csv`;
  a.click();
  URL.revokeObjectURL(url);
}

function DriverReviewModal({
  driverId,
  onClose,
  onUpdated,
}: {
  driverId: string;
  onClose: () => void;
  onUpdated: () => void;
}) {
  const { fetchToken } = useAuthToken();
  const [detail, setDetail] = useState<AdminDriverDetail | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [rejectReason, setRejectReason] = useState('');
  const [acting, setActing] = useState(false);

  useEffect(() => {
    let cancelled = false;
    void (async () => {
      setLoading(true);
      setError(null);
      try {
        const token = await fetchToken();
        if (!token) throw new Error('Not authenticated.');
        const data = await getAdminDriverDetail(token, driverId);
        if (!cancelled) setDetail(data);
      } catch (err) {
        if (!cancelled)
          setError(err instanceof Error ? err.message : 'Failed to load application.');
      } finally {
        if (!cancelled) setLoading(false);
      }
    })();
    return () => {
      cancelled = true;
    };
  }, [driverId, fetchToken]);

  const onApprove = async () => {
    setActing(true);
    setError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Not authenticated.');
      await approveDriverApplication(token, driverId);
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approve failed.');
    } finally {
      setActing(false);
    }
  };

  const onReject = async () => {
    if (!rejectReason.trim()) {
      setError('Enter a rejection reason for the driver.');
      return;
    }
    setActing(true);
    setError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Not authenticated.');
      await rejectDriverApplication(token, driverId, rejectReason.trim());
      onUpdated();
      onClose();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Reject failed.');
    } finally {
      setActing(false);
    }
  };

  const row = (label: string, value: React.ReactNode) => (
    <div className="grid grid-cols-3 gap-2 border-b border-neutral-200 py-2 text-sm">
      <dt className="font-bold uppercase text-xs text-muted-foreground">{label}</dt>
      <dd className="col-span-2 font-semibold text-ink">{value}</dd>
    </div>
  );

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center bg-black/60 p-4">
      <div className="flex max-h-[90vh] w-full max-w-3xl flex-col admin-panel">
        <div className="flex items-center justify-between border-b border-border bg-brand px-6 py-4">
          <h2 className="font-bold text-white">Driver application</h2>
          <button
            type="button"
            onClick={onClose}
            className="rounded-lg border border-white/20 p-1.5 text-muted-foreground hover:text-white"
          >
            <X className="h-4 w-4" />
          </button>
        </div>
        <div className="overflow-y-auto p-6">
          {loading ? <p className="text-sm font-semibold text-muted-foreground">Loading…</p> : null}
          {error ? <p className="mb-3 text-sm font-semibold text-red-700">{error}</p> : null}
          {detail ? (
            <dl>
              {row('Status', detail.status ?? '—')}
              {row('Name', detail.user.fullName)}
              {row('Email', detail.user.email)}
              {row('Phone', detail.user.phone ?? '—')}
              {row('Address', detail.addressText ?? detail.primaryCity)}
              {row('License categories', (detail.licenseCategories ?? []).join(', ') || '—')}
              {row('Transmission', detail.transmission ?? '—')}
              {row('Experience', `${detail.yearsExperience} years`)}
              {row(
                'Rates',
                [
                  detail.dailyRateRwf
                    ? `${formatRwf(Number(detail.dailyRateRwf))} RWF / day`
                    : null,
                  detail.monthlyRateRwf
                    ? `${formatRwf(Number(detail.monthlyRateRwf))} RWF / month`
                    : null,
                ]
                  .filter(Boolean)
                  .join(' · ') || '—',
              )}
              {row('Languages', (detail.languages ?? []).join(', ') || '—')}
              {row('Certifications', (detail.certifications ?? []).join(' · ') || '—')}
              <div className="grid grid-cols-2 gap-4 pt-4">
                {detail.idDocumentUrl ? (
                  <div>
                    <p className="mb-1 text-xs font-bold uppercase text-muted-foreground">
                      National ID
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={detail.idDocumentUrl}
                      alt="National ID"
                      className="max-h-48 w-full rounded border border-border object-contain"
                    />
                  </div>
                ) : null}
                {detail.licenseDocumentUrl ? (
                  <div>
                    <p className="mb-1 text-xs font-bold uppercase text-muted-foreground">
                      Driving license
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={detail.licenseDocumentUrl}
                      alt="License"
                      className="max-h-48 w-full rounded border border-border object-contain"
                    />
                  </div>
                ) : null}
                {detail.user.avatarUrl ? (
                  <div>
                    <p className="mb-1 text-xs font-bold uppercase text-muted-foreground">
                      Profile photo
                    </p>
                    {/* eslint-disable-next-line @next/next/no-img-element */}
                    <img
                      src={detail.user.avatarUrl}
                      alt="Profile"
                      className="max-h-48 w-full rounded border border-border object-cover"
                    />
                  </div>
                ) : null}
              </div>
            </dl>
          ) : null}
        </div>
        {detail?.status === 'pending_approval' ? (
          <div className="space-y-3 border-t border-border bg-muted p-4">
            <textarea
              value={rejectReason}
              onChange={(e) => setRejectReason(e.target.value)}
              placeholder="Rejection reason (required if rejecting)"
              className="min-h-[72px] w-full rounded border border-border px-3 py-2 text-sm font-medium"
            />
            <div className="flex flex-wrap justify-end gap-2">
              <button
                type="button"
                disabled={acting}
                onClick={() => void onReject()}
                className="rounded border border-red-200 bg-card px-4 py-2 text-sm font-bold text-red-700"
              >
                Reject
              </button>
              <button
                type="button"
                disabled={acting}
                onClick={() => void onApprove()}
                className="rounded border border-border bg-emerald-400 px-4 py-2 text-sm font-bold text-ink "
              >
                Approve
              </button>
            </div>
          </div>
        ) : null}
      </div>
    </div>
  );
}

export default function AdminDriversPage() {
  const searchParams = useSearchParams();
  const { fetchToken, isLoaded, isSignedIn } = useAuthToken();
  const [data, setData] = useState<{ items: AdminDriverItem[]; total: number; page: number }>({
    items: [],
    total: 0,
    page: 1,
  });
  const [filters, setFilters] = useState<ListDriversFilters>(() => {
    const search = searchParams.get('search')?.trim() ?? '';
    return {
      search,
      status: 'all',
      page: 1,
      pageSize: PAGE_SIZE,
    };
  });
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [actingId, setActingId] = useState<string | null>(null);
  const [reviewId, setReviewId] = useState<string | null>(null);

  const loadDrivers = useCallback(async () => {
    if (!isLoaded || !isSignedIn) {
      if (isLoaded) setLoading(false);
      return;
    }
    setLoading(true);
    setError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Session not ready.');
      const res = await listAdminDrivers(token, {
        search: filters.search,
        status: filters.status && filters.status !== 'all' ? filters.status : undefined,
        page: filters.page,
        pageSize: PAGE_SIZE,
      });
      setData({ items: res.items, total: res.total, page: res.page });
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load drivers.');
    } finally {
      setLoading(false);
    }
  }, [fetchToken, isLoaded, isSignedIn, filters.search, filters.status, filters.page]);

  useEffect(() => {
    void loadDrivers();
  }, [loadDrivers]);

  const onDriverVerified = async (driverProfileId: string, verified: boolean) => {
    setActingId(driverProfileId);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Session not ready.');
      await setDriverVerifiedBadge(token, driverProfileId, verified);
      await loadDrivers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update verified badge.');
    } finally {
      setActingId(null);
    }
  };

  const onDriverVisibility = async (
    driverProfileId: string,
    status: AdminListingMarketplaceStatus,
  ) => {
    setActingId(driverProfileId);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Session not ready.');
      await setAdminDriverMarketplaceStatus(token, driverProfileId, status);
      await loadDrivers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to update driver visibility.');
    } finally {
      setActingId(null);
    }
  };

  const onDelete = async (driverProfileId: string) => {
    if (!window.confirm('Remove this driver profile? This cannot be undone.')) return;
    setActingId(driverProfileId);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Session not ready.');
      await deleteDriver(token, driverProfileId);
      await loadDrivers();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to delete driver.');
    } finally {
      setActingId(null);
    }
  };

  const totalPages = Math.ceil(data.total / PAGE_SIZE) || 1;
  return (
    <main className={adminPage}>
      <AdminPageHeader
        title="Drivers"
        description="Approve drivers before they appear on the site. Use Verify for the public verified badge (separate from approval)."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <select
              value={filters.status ?? 'all'}
              onChange={(e) => setFilters((f) => ({ ...f, status: e.target.value, page: 1 }))}
              className={adminSelect}
            >
              <option value="all">All statuses</option>
              {APPROVAL_STATUSES.map((status) => (
                <option key={status} value={status}>
                  {status.replace('_', ' ')}
                </option>
              ))}
            </select>
            <input
              type="search"
              placeholder="Search by name or email…"
              value={filters.search ?? ''}
              onChange={(e) => setFilters((f) => ({ ...f, search: e.target.value, page: 1 }))}
              className={`h-9 min-w-[12rem] ${adminInput}`}
            />
            <button
              type="button"
              onClick={() => exportDriversCsv(data.items)}
              disabled={data.items.length === 0}
              className={adminBtnGhost}
            >
              <Download className="h-4 w-4" />
              Export CSV
            </button>
            <button type="button" onClick={() => void loadDrivers()} className={adminBtnGhost}>
              <RefreshCw className={`h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </button>
          </div>
        }
      />

      {reviewId ? (
        <DriverReviewModal
          driverId={reviewId}
          onClose={() => setReviewId(null)}
          onUpdated={() => void loadDrivers()}
        />
      ) : null}

      {error && (
        <div className="rounded border border-red-200 bg-red-50 p-3 text-sm font-semibold text-red-700 ">
          {error}
        </div>
      )}

      <div className="admin-panel">
        <div className="overflow-auto">
          <table className="min-w-full text-left text-sm">
            <thead>
              <tr className="bg-brand text-white">
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                  Driver
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                  Category
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                  Experience
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                  Daily Rate
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                  Status
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                  Verified
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                  Visibility
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                  City
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide">
                  Joined
                </th>
                <th className="px-5 py-3 text-[11px] font-semibold uppercase tracking-wide text-right">
                  Actions
                </th>
              </tr>
            </thead>
            <tbody>
              {loading ? (
                Array.from({ length: 5 }).map((_, i) => <TableRowSkeleton key={i} cols={10} />)
              ) : data.items.length === 0 ? (
                <tr>
                  <td
                    className="px-5 py-10 text-center font-semibold text-muted-foreground"
                    colSpan={10}
                  >
                    {filters.status === 'pending_approval'
                      ? 'No pending driver applications.'
                      : 'No driver profiles found.'}
                  </td>
                </tr>
              ) : (
                data.items.map((driver) => (
                  <tr
                    key={driver.id}
                    className="border-t border-border hover:bg-brand-soft transition-colors"
                  >
                    <td className="px-5 py-3">
                      <div className="font-bold text-ink">{driver.user.fullName}</div>
                      <div className="text-xs font-medium text-muted-foreground">
                        {driver.user.email}
                      </div>
                    </td>
                    <td className="px-5 py-3">
                      <span className="rounded border border-border px-2 py-0.5 text-xs font-bold capitalize bg-white">
                        {driver.driverCategory.replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3 text-sm font-semibold text-ink/80">
                      {driver.yearsExperience} yr{driver.yearsExperience !== 1 ? 's' : ''}
                    </td>
                    <td className="px-5 py-3 text-sm font-bold text-ink">
                      RWF {new Intl.NumberFormat('en-RW').format(driver.dailyRateRwf)}
                      <span className="text-xs font-normal text-muted-foreground">/day</span>
                    </td>
                    <td className="px-5 py-3">
                      <span
                        className={`rounded border px-2 py-0.5 text-xs font-bold capitalize ${STATUS_BADGE[driver.status ?? 'draft'] ?? STATUS_BADGE.draft}`}
                      >
                        {(driver.status ?? 'draft').replace('_', ' ')}
                      </span>
                    </td>
                    <td className="px-5 py-3">
                      {driver.status === 'approved' ? (
                        driver.adminVerifiedAt ? (
                          <div className="flex flex-col gap-1">
                            <span className="text-xs font-bold text-emerald-800">Yes</span>
                            <button
                              type="button"
                              disabled={actingId === driver.id}
                              onClick={() => void onDriverVerified(driver.id, false)}
                              className="text-left text-[10px] font-bold text-muted-foreground underline hover:text-ink"
                            >
                              Remove badge
                            </button>
                          </div>
                        ) : (
                          <button
                            type="button"
                            disabled={actingId === driver.id}
                            onClick={() => void onDriverVerified(driver.id, true)}
                            className="rounded border border-brand bg-brand-soft px-2 py-1 text-[10px] font-bold uppercase text-brand "
                          >
                            Mark verified
                          </button>
                        )
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3">
                      {driver.status === 'approved' ? (
                        <select
                          className="h-8 max-w-[6.5rem] rounded-xl border border-border bg-card px-1 text-[10px] font-bold uppercase"
                          value={
                            (driver.marketplaceVisibility as AdminListingMarketplaceStatus) ??
                            'active'
                          }
                          disabled={actingId === driver.id}
                          onChange={(e) =>
                            void onDriverVisibility(
                              driver.id,
                              e.target.value as AdminListingMarketplaceStatus,
                            )
                          }
                          title="Visibility in driver search"
                        >
                          {VISIBILITY_OPTIONS.map((s) => (
                            <option key={s} value={s}>
                              {s}
                            </option>
                          ))}
                        </select>
                      ) : (
                        <span className="text-xs text-muted-foreground">—</span>
                      )}
                    </td>
                    <td className="px-5 py-3 text-sm font-semibold text-ink/80">
                      {driver.primaryCity}
                    </td>
                    <td className="px-5 py-3 text-xs font-medium text-muted-foreground">
                      {new Date(driver.createdAt).toLocaleDateString()}
                    </td>
                    <td className="px-5 py-3">
                      <div className="flex justify-end gap-2">
                        <button
                          type="button"
                          onClick={() => setReviewId(driver.id)}
                          className="rounded border border-border bg-sun px-2 py-1 text-xs font-bold "
                        >
                          Review
                        </button>
                        <button
                          type="button"
                          disabled={actingId === driver.id}
                          onClick={() => void onDelete(driver.id)}
                          className="rounded border border-red-200 p-1.5 text-red-700 hover:bg-red-50 disabled:opacity-40 transition-colors"
                          title="Remove driver"
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                        </button>
                      </div>
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
        {totalPages > 1 && (
          <div className="flex items-center justify-between border-t border-border px-4 py-3 bg-muted">
            <p className="text-sm font-semibold text-muted-foreground">
              Page {data.page} of {totalPages} · {data.total} total
            </p>
            <div className="flex gap-2">
              <button
                type="button"
                className="rounded border border-border px-3 py-1.5 text-sm font-bold transition disabled:opacity-40"
                disabled={data.page <= 1}
                onClick={() => setFilters((f) => ({ ...f, page: Math.max(1, (f.page ?? 1) - 1) }))}
              >
                ← Previous
              </button>
              <button
                type="button"
                className="rounded border border-border px-3 py-1.5 text-sm font-bold transition disabled:opacity-40"
                disabled={data.page >= totalPages}
                onClick={() =>
                  setFilters((f) => ({ ...f, page: Math.min(totalPages, (f.page ?? 1) + 1) }))
                }
              >
                Next →
              </button>
            </div>
          </div>
        )}
      </div>
    </main>
  );
}
