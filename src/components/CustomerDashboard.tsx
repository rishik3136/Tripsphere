import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { ArrowRight, Bell, Bookmark, Bus, Check, Download, Plane, Search, TrainFront } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js';
import { api } from '../api/client';
import type { AppView, CustomerDashboardData, SearchPrefill, User } from '../types';
import { ChartCanvas } from './ChartCanvas';
import { TripSphereLogo } from './Navbar';

interface CustomerDashboardProps {
  user: User | null;
  darkMode: boolean;
  onNavigate: (view: AppView) => void;
  onSearchSubmit: (prefill: SearchPrefill) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export const CustomerDashboard: React.FC<CustomerDashboardProps> = ({
  user,
  darkMode,
  onNavigate,
  onSearchSubmit,
  onNotify,
}) => {
  const [data, setData] = useState<CustomerDashboardData | null>(null);
  const [loading, setLoading] = useState(false);

  const loadDashboard = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.getCustomerDashboard();
      setData(res);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load dashboard.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadDashboard();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const modeSpendChart = useMemo<ChartConfiguration>(() => {
    const spend = data?.charts.mode_spend || { bus: 0, train: 0, flight: 0 };
    const counts = data?.charts.mode_counts || { bus: 0, train: 0, flight: 0 };
    const textColor = darkMode ? '#CBD5E1' : '#475569';
    const gridColor = darkMode ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';

    return {
      type: 'bar',
      data: {
        labels: ['Bus', 'Train', 'Flight'],
        datasets: [
          {
            label: 'Verified Spend (₹)',
            data: [spend.bus, spend.train, spend.flight],
            backgroundColor: ['#0A2558', '#1D4ED8', '#F97316'],
            borderRadius: 8,
            maxBarThickness: 48,
          },
          {
            label: 'Bookings Count (×1000 scale ref)',
            data: [counts.bus * 500, counts.train * 500, counts.flight * 500],
            hidden: true,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { display: false },
        },
        scales: {
          x: {
            ticks: { color: textColor, font: { family: 'DM Sans', weight: 600 } },
            grid: { display: false },
          },
          y: {
            beginAtZero: true,
            ticks: { color: textColor, font: { family: 'Outfit', weight: 600 } },
            grid: { color: gridColor },
          },
        },
      },
    };
  }, [data, darkMode]);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          Sign in to open your Traveler Dashboard
        </h1>
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="mt-5 px-5 py-2.5 rounded-lg bg-blue-700 text-white text-sm font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleMarkRead = async () => {
    try {
      await api.markNotificationsRead();
      await loadDashboard();
      onNotify('success', 'Notifications marked as read.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update notifications.');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8"
    >
      {/* Branded Executive Traveler Header Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#07193D] via-[#0A2558] to-[#12397D] text-white p-6 sm:p-8 shadow-lg shadow-blue-950/20 flex flex-col lg:flex-row lg:items-center justify-between gap-6">
        <div className="space-y-3">
          <div className="flex flex-wrap items-center gap-3">
            <TripSphereLogo className="h-10 w-auto" />
            <span className="text-xs font-semibold text-orange-300">Traveler Workspace</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight">
            Welcome back, {user.full_name}
          </h1>
          <p className="text-xs text-blue-100/85">
            {user.email} · <span className="font-num">{user.mobile_number}</span> ·{' '}
            {user.is_email_verified ? 'Email Verified' : 'Email Unverified'}
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <button
            type="button"
            onClick={() => onNavigate('bus')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Bus className="w-3.5 h-3.5 text-orange-300" />
            Buses
          </button>
          <button
            type="button"
            onClick={() => onNavigate('train')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <TrainFront className="w-3.5 h-3.5 text-orange-300" />
            Trains
          </button>
          <button
            type="button"
            onClick={() => onNavigate('flight')}
            className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg bg-white/10 hover:bg-white/20 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            <Plane className="w-3.5 h-3.5 text-orange-300" />
            Flights
          </button>
          <button
            type="button"
            onClick={() => onNavigate('profile')}
            className="px-4 py-2 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition-colors cursor-pointer"
          >
            Edit Profile
          </button>
        </div>
      </div>

      {/* 4-Column Animated KPI Strip */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        {[
          { label: 'Total Bookings', value: data?.summary.total_bookings ?? 0, accent: 'text-[#0A2558] dark:text-white' },
          { label: 'Upcoming Journeys', value: data?.summary.upcoming_count ?? 0, accent: 'text-blue-700 dark:text-blue-400' },
          { label: 'Completed Trips', value: data?.summary.completed_count ?? 0, accent: 'text-emerald-700 dark:text-emerald-400' },
          { label: 'Cancelled Bookings', value: data?.summary.cancelled_count ?? 0, accent: 'text-orange-600 dark:text-orange-400' },
        ].map((kpi, idx) => (
          <motion.div
            key={kpi.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.22, delay: idx * 0.04 }}
            whileHover={{ y: -2 }}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 shadow-xs hover:border-blue-400/70 transition-all"
          >
            <p className="text-xs font-medium text-slate-500 dark:text-slate-400">{kpi.label}</p>
            <p className={`mt-2 text-3xl font-num font-extrabold ${kpi.accent}`}>
              {loading ? '—' : kpi.value}
            </p>
          </motion.div>
        ))}
      </div>

      {/* Upcoming Journeys + Spend Chart */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">Upcoming Journeys</h2>
            <button
              type="button"
              onClick={() => onNavigate('my-bookings')}
              className="text-xs font-semibold text-blue-700 dark:text-blue-400 hover:underline cursor-pointer"
            >
              View All
            </button>
          </div>

          {!data || data.upcoming_bookings.length === 0 ? (
            <div className="py-10 text-center">
              <p className="text-sm text-slate-500 dark:text-slate-400">No upcoming journeys scheduled yet.</p>
              <button
                type="button"
                onClick={() => onNavigate('bus')}
                className="mt-3 px-4 py-2 rounded-lg bg-blue-700 text-white text-xs font-semibold cursor-pointer"
              >
                Search Routes
              </button>
            </div>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.upcoming_bookings.map((b) => (
                <div key={b.id} className="py-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div>
                    <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-mono font-semibold text-slate-900 dark:text-white">
                        {b.booking_reference}
                      </span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase">{b.mode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{b.booking_status}</span>
                    </div>
                    <p className="mt-1 text-sm font-semibold text-slate-900 dark:text-white">
                      {b.origin_name} → {b.destination_name}
                    </p>
                    <p className="text-xs text-slate-500 font-mono tabular-num">
                      {b.journey_date} · {b.departure_time} – {b.arrival_time}
                    </p>
                  </div>
                  <div className="flex items-center gap-2.5">
                    {(b.booking_status === 'CONFIRMED' || b.booking_status === 'DEMO_CONFIRMED') && (
                      <button
                        type="button"
                        onClick={() =>
                          void api
                            .downloadTicketPdf(b.id, b.booking_reference)
                            .catch((e) => onNotify('error', e.message))
                        }
                        className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        PDF Ticket
                      </button>
                    )}
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>

        <div className="lg:col-span-5 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-baseline justify-between mb-4">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Verified Spend by Mode
            </h2>
            <span className="text-sm font-mono font-bold tabular-num text-blue-700 dark:text-blue-400">
              ₹{(data?.summary.total_verified_spend ?? 0).toLocaleString('en-IN')}
            </span>
          </div>
          <ChartCanvas config={modeSpendChart} heightClass="h-56" />
        </div>
      </div>

      {/* Favourite Routes, Search History & Notifications */}
      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Favourites */}
        <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center gap-2 mb-4">
            <Bookmark className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">Favourite Routes</h2>
          </div>
          {!data || data.favourite_routes.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">
              Bookmark routes from Bus, Train, or Flight search results to access them here.
            </p>
          ) : (
            <div className="space-y-3">
              {data.favourite_routes.map((fav) => (
                <button
                  key={fav.favourite_id}
                  type="button"
                  onClick={() =>
                    onSearchSubmit({
                      mode: fav.mode,
                      origin: fav.origin_name,
                      destination: fav.destination_name,
                      date: new Date().toISOString().split('T')[0],
                      passengers: 1,
                    })
                  }
                  className="w-full text-left p-3 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 hover:border-blue-600 flex items-center justify-between cursor-pointer"
                >
                  <div>
                    <p className="text-xs uppercase font-semibold text-blue-700 dark:text-blue-400">{fav.mode}</p>
                    <p className="text-sm font-semibold text-slate-900 dark:text-white">
                      {fav.origin_name} → {fav.destination_name}
                    </p>
                  </div>
                  <ArrowRight className="w-4 h-4 text-slate-400" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Recent Searches */}
        <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center gap-2 mb-4">
            <Search className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">Recent Searches</h2>
          </div>
          {!data || data.search_history.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">Your recent searches will appear here.</p>
          ) : (
            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {data.search_history.slice(0, 5).map((sh) => (
                <button
                  key={sh.id}
                  type="button"
                  onClick={() =>
                    onSearchSubmit({
                      mode: sh.mode,
                      origin: sh.origin === 'All' ? '' : sh.origin,
                      destination: sh.destination === 'All' ? '' : sh.destination,
                      date: sh.journey_date,
                      passengers: sh.passengers,
                    })
                  }
                  className="w-full text-left py-2.5 flex items-center justify-between gap-2 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
                >
                  <div>
                    <p className="text-xs font-semibold text-slate-900 dark:text-white">
                      {sh.origin} → {sh.destination}
                    </p>
                    <p className="text-[11px] font-mono text-slate-500">
                      {sh.mode.toUpperCase()} · {sh.journey_date} · {sh.results_count} found
                    </p>
                  </div>
                  <ArrowRight className="w-3.5 h-3.5 text-slate-400 shrink-0" />
                </button>
              ))}
            </div>
          )}
        </section>

        {/* Notifications */}
        <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
          <div className="flex items-center justify-between mb-4">
            <div className="flex items-center gap-2">
              <Bell className="w-4 h-4 text-blue-700 dark:text-blue-400" />
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">Notifications</h2>
            </div>
            {data && data.notifications.some((n) => !n.is_read) && (
              <button
                type="button"
                onClick={() => void handleMarkRead()}
                className="inline-flex items-center gap-1 text-[11px] font-semibold text-blue-700 dark:text-blue-400 cursor-pointer"
              >
                <Check className="w-3 h-3" />
                Mark read
              </button>
            )}
          </div>
          {!data || data.notifications.length === 0 ? (
            <p className="text-xs text-slate-500 dark:text-slate-400">No notifications yet.</p>
          ) : (
            <div className="space-y-3 max-h-64 overflow-y-auto pr-1">
              {data.notifications.map((n) => (
                <div
                  key={n.id}
                  className={`p-3 rounded-lg border text-xs ${
                    n.is_read
                      ? 'border-slate-100 dark:border-slate-800 bg-transparent text-slate-500 dark:text-slate-400'
                      : 'border-blue-200 dark:border-blue-900 bg-blue-50/50 dark:bg-blue-950/30 text-slate-800 dark:text-slate-200'
                  }`}
                >
                  <p className="font-semibold text-slate-900 dark:text-white">{n.title}</p>
                  <p className="mt-0.5 leading-relaxed">{n.message}</p>
                </div>
              ))}
            </div>
          )}
        </section>
      </div>

      {/* Payment History Table */}
      <section className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden">
        <div className="px-6 py-4 border-b border-slate-200 dark:border-slate-800">
          <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">Payment History</h2>
        </div>
        {!data || data.payment_history.length === 0 ? (
          <p className="p-6 text-sm text-slate-500 dark:text-slate-400">No payment transactions recorded yet.</p>
        ) : (
          <div className="overflow-x-auto">
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500 dark:text-slate-400">
                <tr>
                  <th className="py-3 px-4 font-semibold">Transaction Ref</th>
                  <th className="py-3 px-4 font-semibold">Booking</th>
                  <th className="py-3 px-4 font-semibold">Method</th>
                  <th className="py-3 px-4 font-semibold">Status</th>
                  <th className="py-3 px-4 font-semibold text-right">Amount</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {data.payment_history.map((p) => (
                  <tr key={p.id}>
                    <td className="py-3 px-4 font-mono font-medium text-slate-900 dark:text-white">
                      {p.transaction_ref}
                    </td>
                    <td className="py-3 px-4 font-mono text-slate-600 dark:text-slate-300">
                      {p.booking_reference} ({p.mode?.toUpperCase()})
                    </td>
                    <td className="py-3 px-4 text-slate-600 dark:text-slate-300">{p.payment_method}</td>
                    <td className="py-3 px-4 font-semibold">
                      <span
                        className={
                          p.status === 'VERIFIED'
                            ? 'text-emerald-700 dark:text-emerald-400'
                            : p.status === 'FAILED'
                            ? 'text-red-700 dark:text-red-400'
                            : 'text-amber-700 dark:text-amber-400'
                        }
                      >
                        {p.status}
                      </span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-num font-semibold text-right text-slate-900 dark:text-white">
                      ₹{p.amount.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </section>
    </motion.div>
  );
};
