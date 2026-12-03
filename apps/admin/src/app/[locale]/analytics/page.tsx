'use client';

import { useEffect, useState } from 'react';

import { AdminAnalyticsPanels } from '@/components/admin/admin-analytics-panels';
import { AdminPageHeader } from '@/components/admin/admin-page-header';
import { adminError, adminPage, adminPanel, adminPanelBody } from '@/components/admin/admin-ui';
import { getAdminAnalytics, type AdminAnalytics } from '@/lib/api';
import { useAuthToken } from '@/lib/use-auth-token';

const AUTH_ERROR_MSG = 'Session not ready. Please refresh the page or sign out and sign in again.';

export default function AdminAnalyticsPage() {
  const { fetchToken, isLoaded, isSignedIn } = useAuthToken();
  const [analytics, setAnalytics] = useState<AdminAnalytics | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    async function load() {
      if (!isLoaded || !isSignedIn) {
        if (isLoaded) setLoading(false);
        return;
      }
      setLoading(true);
      setError(null);
      try {
        const token = await fetchToken();
        if (!token) throw new Error(AUTH_ERROR_MSG);
        setAnalytics(await getAdminAnalytics(token));
      } catch (loadError) {
        setError(loadError instanceof Error ? loadError.message : 'Failed to load analytics.');
      } finally {
        setLoading(false);
      }
    }
    void load();
  }, [fetchToken, isLoaded, isSignedIn]);

  return (
    <main className={adminPage}>
      <AdminPageHeader
        title="Analytics"
        description="Cars, drivers, taxis, and bookings for the live site and the last six months."
      />
      {loading ? (
        <div className={`${adminPanel} ${adminPanelBody} text-center text-muted-foreground`}>
          Loading analytics…
        </div>
      ) : error ? (
        <div className={adminError}>
          <span className="flex-1">{error}</span>
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="font-bold underline"
          >
            Retry
          </button>
        </div>
      ) : !analytics ? (
        <div className={`${adminPanel} ${adminPanelBody} text-center text-muted-foreground`}>
          No analytics data available.{' '}
          <button
            type="button"
            onClick={() => window.location.reload()}
            className="font-bold underline text-ink"
          >
            Retry
          </button>
        </div>
      ) : (
        <AdminAnalyticsPanels analytics={analytics} />
      )}
    </main>
  );
}
