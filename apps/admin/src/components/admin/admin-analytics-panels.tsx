'use client';

import {
  Bar,
  BarChart,
  CartesianGrid,
  Cell,
  Legend,
  Pie,
  PieChart,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';

import { adminPanel, adminPanelBody } from '@/components/admin/admin-ui';
import type { AdminAnalytics } from '@/lib/api';

const CAR = '#2f8f5b';
const DRIVER = '#14221f';
const TAXI = '#d4a017';
const OUTCOME_COLORS: Record<string, string> = {
  Completed: '#10b981',
  Confirmed: '#3b82f6',
  Waiting: '#d4a017',
  Cancelled: '#ef4444',
  Declined: '#94a3b8',
  Disputed: '#7c3aed',
};

function formatMonth(key: string) {
  const [year, month] = key.split('-').map(Number);
  if (!year || !month) return key;
  return new Date(year, month - 1, 1).toLocaleString('en', { month: 'short', year: '2-digit' });
}

function withMonth<T extends { month: string }>(rows: T[]) {
  return rows.map((row) => ({ ...row, month: formatMonth(row.month) }));
}

export function AdminAnalyticsPanels({ analytics }: { analytics: AdminAnalytics }) {
  const bookings = withMonth(analytics.bookingVolume);
  const supply = withMonth(analytics.supplyGrowth);
  const outcomes = analytics.bookingOutcomes.filter((item) => item.count > 0);
  const services = analytics.serviceMix;
  const { summary } = analytics;

  return (
    <div className="space-y-4">
      <section className="admin-panel grid grid-cols-2 gap-px bg-border lg:grid-cols-3">
        <Metric
          title="Cars on the site"
          value={String(summary.liveCars)}
          hint="Active and booked listings"
        />
        <Metric
          title="Drivers on the site"
          value={String(summary.liveDrivers)}
          hint="Approved and visible"
        />
        <Metric
          title="Taxis on the site"
          value={String(summary.liveTaxis)}
          hint="Published numbers"
        />
        <Metric
          title="Bookings"
          value={String(summary.bookings)}
          hint="Cars and drivers, last 6 months"
        />
        <Metric
          title="Completed"
          value={String(summary.completedBookings)}
          hint="Marked complete in that window"
        />
        <Metric
          title="Cancellation rate"
          value={`${(summary.cancellationRate * 100).toFixed(1)}%`}
          hint="Cancelled by renter, host, or admin"
        />
      </section>

      <div className="grid gap-4 xl:grid-cols-2">
        <Chart
          title="Bookings"
          hint="Car rentals and driver hires. Taxis are contacted directly, so they are not booked here."
        >
          <BarChart data={bookings}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
            <XAxis dataKey="month" tick={{ fontSize: 11, fontWeight: 600 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fontWeight: 600 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="car" name="Cars" stackId="bookings" fill={CAR} />
            <Bar
              dataKey="driver"
              name="Drivers"
              stackId="bookings"
              fill={DRIVER}
              radius={[4, 4, 0, 0]}
            />
          </BarChart>
        </Chart>

        <Chart
          title="How bookings end"
          hint="Waiting means the booking desk still needs to call the provider."
          empty={outcomes.length === 0 ? 'No bookings in the last 6 months.' : undefined}
        >
          <PieChart>
            <Pie
              data={outcomes}
              dataKey="count"
              nameKey="label"
              innerRadius={48}
              outerRadius={78}
              paddingAngle={2}
            >
              {outcomes.map((entry) => (
                <Cell key={entry.label} fill={OUTCOME_COLORS[entry.label] ?? '#94a3b8'} />
              ))}
            </Pie>
            <Tooltip />
            <Legend />
          </PieChart>
        </Chart>

        <Chart
          title="What people book"
          hint="Car rental, a hired driver, an airport transfer, or a private driver."
        >
          <BarChart data={services} layout="vertical" margin={{ left: 24 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
            <XAxis type="number" allowDecimals={false} tick={{ fontSize: 11, fontWeight: 600 }} />
            <YAxis
              type="category"
              dataKey="label"
              width={120}
              tick={{ fontSize: 11, fontWeight: 600 }}
            />
            <Tooltip />
            <Bar dataKey="count" name="Bookings" fill={CAR} radius={[0, 4, 4, 0]} />
          </BarChart>
        </Chart>

        <Chart
          title="New supply"
          hint="Car listings, driver profiles, and taxi numbers added each month."
        >
          <BarChart data={supply}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
            <XAxis dataKey="month" tick={{ fontSize: 11, fontWeight: 600 }} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fontWeight: 600 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="cars" name="Cars" stackId="supply" fill={CAR} />
            <Bar dataKey="drivers" name="Drivers" stackId="supply" fill={DRIVER} />
            <Bar dataKey="taxis" name="Taxis" stackId="supply" fill={TAXI} radius={[4, 4, 0, 0]} />
          </BarChart>
        </Chart>

        <Chart
          title="Where the marketplace is"
          hint="Live cars, drivers, and taxis by city."
          empty={analytics.cities.length === 0 ? 'Nothing is live on the site yet.' : undefined}
        >
          <BarChart data={analytics.cities}>
            <CartesianGrid strokeDasharray="3 3" stroke="#e5e5e5" />
            <XAxis dataKey="city" tick={{ fontSize: 11, fontWeight: 600 }} interval={0} />
            <YAxis allowDecimals={false} tick={{ fontSize: 11, fontWeight: 600 }} />
            <Tooltip />
            <Legend />
            <Bar dataKey="cars" name="Cars" fill={CAR} />
            <Bar dataKey="drivers" name="Drivers" fill={DRIVER} />
            <Bar dataKey="taxis" name="Taxis" fill={TAXI} />
          </BarChart>
        </Chart>
      </div>
    </div>
  );
}

function Metric({ title, value, hint }: { title: string; value: string; hint: string }) {
  return (
    <article className="bg-card px-5 py-4">
      <p className="text-[11px] font-semibold uppercase tracking-wide text-muted-foreground">
        {title}
      </p>
      <p className="mt-2 text-2xl font-bold text-ink">{value}</p>
      <p className="mt-1.5 text-xs font-medium text-muted-foreground">{hint}</p>
    </article>
  );
}

function Chart({
  title,
  hint,
  empty,
  children,
}: {
  title: string;
  hint: string;
  empty?: string;
  children: React.ReactNode;
}) {
  return (
    <section className={`${adminPanel} ${adminPanelBody}`}>
      <h2 className="text-base font-bold text-ink">{title}</h2>
      <p className="mb-4 mt-1 text-xs font-medium text-muted-foreground">{hint}</p>
      <div className="h-64">
        {empty ? (
          <div className="flex h-full items-center justify-center text-sm font-semibold text-muted-foreground">
            {empty}
          </div>
        ) : (
          <ResponsiveContainer width="100%" height="100%">
            {children as React.ReactElement}
          </ResponsiveContainer>
        )}
      </div>
    </section>
  );
}
