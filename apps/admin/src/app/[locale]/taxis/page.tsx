'use client';

import { Check, RefreshCw, Trash2 } from 'lucide-react';
import { useCallback, useEffect, useState } from 'react';

import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { adminBtnDanger, adminBtnGhost, adminBtnPrimary, adminInput, adminPage } from '@/components/admin/admin-ui';
import { TableRowSkeleton } from '@/components/ui/skeleton';
import { approveAdminTaxi, deleteAdminTaxi, listAdminTaxis, setAdminTaxiStatus, type AdminTaxiItem } from '@/lib/api';
import { useAuthToken } from '@/lib/use-auth-token';

const STATUSES = ['pending', 'active', 'inactive', 'booked', 'rejected'] as const;
const STATUS_BADGE: Record<string, string> = {
  active: 'bg-emerald-100 text-emerald-900 border-emerald-300',
  inactive: 'bg-muted text-ink border-border',
  booked: 'bg-blue-100 text-blue-900 border-blue-300',
  pending: 'bg-amber-100 text-amber-900 border-amber-300',
  rejected: 'bg-red-100 text-red-900 border-red-300',
};

function needsApproval(status: string) {
  return status === 'pending' || status === 'rejected' || status === 'approved';
}

export default function AdminTaxisPage() {
  const { fetchToken } = useAuthToken();
  const [items, setItems] = useState<AdminTaxiItem[]>([]);
  const [total, setTotal] = useState(0);
  const [search, setSearch] = useState('');
  const [statusFilter, setStatusFilter] = useState('all');
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [busyId, setBusyId] = useState<string | null>(null);

  const load = useCallback(async () => {
    setLoading(true);
    setError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Not authenticated.');
      const data = await listAdminTaxis(token, {
        search: search.trim() || undefined,
        status: statusFilter && statusFilter !== 'all' ? statusFilter : undefined,
        pageSize: 50,
      });
      setItems(data.items);
      setTotal(data.total);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to load taxis.');
    } finally {
      setLoading(false);
    }
  }, [fetchToken, search, statusFilter]);

  useEffect(() => {
    void load();
  }, [load]);

  async function onStatusChange(taxi: AdminTaxiItem, next: string) {
    setBusyId(taxi.id);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Not authenticated.');
      await setAdminTaxiStatus(token, taxi.id, next);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Update failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function onApprove(taxi: AdminTaxiItem) {
    setBusyId(taxi.id);
    setError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Not authenticated.');
      await approveAdminTaxi(token, taxi.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Approve failed.');
    } finally {
      setBusyId(null);
    }
  }

  async function onDelete(taxi: AdminTaxiItem) {
    if (!window.confirm(`Delete ${taxi.fullName}? They will disappear from the site. This cannot be undone.`)) {
      return;
    }
    setBusyId(taxi.id);
    setError(null);
    try {
      const token = await fetchToken();
      if (!token) throw new Error('Not authenticated.');
      await deleteAdminTaxi(token, taxi.id);
      await load();
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Delete failed.');
    } finally {
      setBusyId(null);
    }
  }

  return (
    <main className={adminPage}>
      <AdminPageHeader
        title="Taxi"
        description={`Approve taxi drivers before they appear on the site · ${total} registered`}
        actions={
          <button type="button" onClick={() => void load()} className={adminBtnGhost}>
            <RefreshCw className="h-4 w-4" />
            Refresh
          </button>
        }
      />

      <div className="flex flex-wrap gap-2">
        <input
          className={`h-10 min-w-[12rem] flex-1 ${adminInput}`}
          placeholder="Search name, phone, city, plate…"
          value={search}
          onChange={(e) => setSearch(e.target.value)}
          onKeyDown={(e) => e.key === 'Enter' && void load()}
        />
        <select
          className="h-10 rounded-xl border border-border bg-card px-3 text-sm font-semibold"
          value={statusFilter}
          onChange={(e) => setStatusFilter(e.target.value)}
        >
          <option value="all">All statuses</option>
          {STATUSES.map((s) => (
            <option key={s} value={s}>
              {s}
            </option>
          ))}
        </select>
      </div>

      {error ? <p className="mb-4 text-sm font-semibold text-red-700">{error}</p> : null}

      <div className="overflow-x-auto admin-panel">
        <table className="w-full min-w-[860px] text-left text-sm">
          <thead className="border-b border-border bg-muted text-xs font-bold uppercase tracking-wide">
            <tr>
              <th className="px-4 py-3">Driver</th>
              <th className="px-4 py-3">Contact</th>
              <th className="px-4 py-3">Work area</th>
              <th className="px-4 py-3">Vehicle</th>
              <th className="px-4 py-3">Status</th>
              <th className="px-4 py-3">Actions</th>
            </tr>
          </thead>
          <tbody>
            {loading
              ? Array.from({ length: 6 }).map((_, i) => <TableRowSkeleton key={i} cols={6} />)
              : items.map((taxi) => (
                  <tr key={taxi.id} className="border-b border-neutral-200 last:border-0">
                    <td className="px-4 py-3">
                      <p className="font-bold text-ink">{taxi.fullName}</p>
                      {taxi.user?.email ? (
                        <p className="text-xs text-muted-foreground">{taxi.user.email}</p>
                      ) : null}
                    </td>
                    <td className="px-4 py-3 text-ink/80">
                      {taxi.phone}
                      {taxi.whatsapp ? (
                        <span className="block text-xs">WA: {taxi.whatsapp}</span>
                      ) : null}
                    </td>
                    <td
                      className="max-w-[200px] truncate px-4 py-3 text-ink/80"
                      title={taxi.workLocationText ?? taxi.city}
                    >
                      {taxi.workLocationText ?? taxi.city}
                    </td>
                    <td className="px-4 py-3 text-ink/80">
                      {taxi.carModel ?? '—'}
                      {taxi.plate ? <span className="block text-xs">{taxi.plate}</span> : null}
                    </td>
                    <td className="px-4 py-3">
                      <select
                        disabled={busyId === taxi.id}
                        className={`rounded border px-2 py-1 text-xs font-bold capitalize ${STATUS_BADGE[taxi.status] ?? 'border-border'}`}
                        value={STATUSES.includes(taxi.status as (typeof STATUSES)[number]) ? taxi.status : 'pending'}
                        onChange={(e) => void onStatusChange(taxi, e.target.value)}
                      >
                        {STATUSES.map((s) => (
                          <option key={s} value={s}>
                            {s}
                          </option>
                        ))}
                      </select>
                    </td>
                    <td className="px-4 py-3">
                      <div className="flex flex-wrap gap-2">
                        {needsApproval(taxi.status) ? (
                          <button
                            type="button"
                            disabled={busyId === taxi.id}
                            onClick={() => void onApprove(taxi)}
                            className={adminBtnPrimary}
                          >
                            <Check className="h-3.5 w-3.5" />
                            Approve
                          </button>
                        ) : null}
                        <button
                          type="button"
                          disabled={busyId === taxi.id}
                          onClick={() => void onDelete(taxi)}
                          className={adminBtnDanger}
                        >
                          <Trash2 className="h-3.5 w-3.5" />
                          Delete
                        </button>
                      </div>
                    </td>
                  </tr>
                ))}
          </tbody>
        </table>
        {!loading && items.length === 0 ? (
          <p className="px-4 py-8 text-center text-sm text-muted-foreground">
            No taxi drivers found.
          </p>
        ) : null}
      </div>

      <p className="mt-4 text-xs text-muted-foreground">
        New taxi drivers stay hidden until you approve them. Only active and booked drivers appear
        in search. Inactive, pending, and rejected drivers stay hidden. Delete removes the profile.
      </p>
    </main>
  );
}
