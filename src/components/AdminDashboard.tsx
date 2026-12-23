import React, { useEffect, useMemo, useState } from 'react';
import { motion } from 'motion/react';
import { Plus, RefreshCw, ShieldAlert } from 'lucide-react';
import type { ChartConfiguration } from 'chart.js';
import { api } from '../api/client';
import type { AdminDashboardData, AppView, PopularRoute, TransportMode, User } from '../types';
import { ChartCanvas } from './ChartCanvas';
import { TripSphereLogo } from './Navbar';

interface AdminDashboardProps {
  user: User | null;
  popularRoutes: PopularRoute[];
  darkMode: boolean;
  onNavigate: (view: AppView) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

type AdminTab = 'overview' | 'users' | 'bookings' | 'schedules' | 'providers' | 'audit';

export const AdminDashboard: React.FC<AdminDashboardProps> = ({
  user,
  popularRoutes,
  darkMode,
  onNavigate,
  onNotify,
}) => {
  const [tab, setTab] = useState<AdminTab>('overview');
  const [dash, setDash] = useState<AdminDashboardData | null>(null);
  const [usersList, setUsersList] = useState<
    Array<{
      id: number;
      full_name: string;
      email: string;
      mobile_number: string;
      role: string;
      is_active: number;
      is_email_verified: number;
      booking_count: number;
      created_at: string;
    }>
  >([]);
  const [bookingsList, setBookingsList] = useState<
    Array<{
      id: number;
      booking_reference: string;
      mode: TransportMode;
      travel_class: string;
      journey_date: string;
      passenger_count: number;
      total_fare: number;
      currency: string;
      booking_status: string;
      payment_status: string;
      provider_mode: string;
      customer_name: string;
      customer_email: string;
      origin_code: string;
      destination_code: string;
      created_at: string;
    }>
  >([]);
  const [loading, setLoading] = useState(false);

  // Add DEMO schedule form
  const [schedMode, setSchedMode] = useState<TransportMode>('bus');
  const [schedRouteId, setSchedRouteId] = useState<number>(popularRoutes[0]?.id || 1);
  const [schedDate, setSchedDate] = useState(new Date().toISOString().split('T')[0]);
  const [schedDep, setSchedDep] = useState('08:30');
  const [schedArr, setSchedArr] = useState('15:45');
  const [schedFare, setSchedFare] = useState('1150');

  const filteredRoutesForMode = popularRoutes.filter((r) => r.mode === schedMode);

  useEffect(() => {
    if (filteredRoutesForMode.length > 0 && !filteredRoutesForMode.some((r) => r.id === schedRouteId)) {
      setSchedRouteId(filteredRoutesForMode[0].id);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [schedMode, popularRoutes]);

  const loadAll = async () => {
    if (!user || user.role !== 'admin') return;
    setLoading(true);
    try {
      const [d, u, b] = await Promise.all([
        api.getAdminDashboard(),
        api.getAdminUsers(),
        api.getAdminBookings(),
      ]);
      setDash(d);
      setUsersList(u.users);
      setBookingsList(b.bookings);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load administrator telemetry.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadAll();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const trendChartConfig = useMemo<ChartConfiguration>(() => {
    const series = dash?.charts.daily_series || [];
    const textColor = darkMode ? '#CBD5E1' : '#475569';
    const gridColor = darkMode ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
    return {
      type: 'bar',
      data: {
        labels: series.map((s) => s.date.slice(5)),
        datasets: [
          {
            label: 'Verified Revenue (₹)',
            data: series.map((s) => s.revenue),
            backgroundColor: '#1D4ED8',
            borderRadius: 6,
            yAxisID: 'y',
          },
          {
            type: 'line' as const,
            label: 'Bookings',
            data: series.map((s) => s.bookings),
            borderColor: '#F97316',
            backgroundColor: '#F97316',
            tension: 0.3,
            yAxisID: 'y1',
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { labels: { color: textColor, font: { family: 'DM Sans', size: 11 } } },
        },
        scales: {
          x: { ticks: { color: textColor, font: { family: 'Outfit' } }, grid: { display: false } },
          y: {
            position: 'left',
            beginAtZero: true,
            ticks: { color: textColor, font: { family: 'Outfit', weight: 600 } },
            grid: { color: gridColor },
          },
          y1: {
            position: 'right',
            beginAtZero: true,
            ticks: { color: textColor, stepSize: 1, font: { family: 'Outfit' } },
            grid: { drawOnChartArea: false },
          },
        },
      },
    };
  }, [dash, darkMode]);

  const modeDoughnutConfig = useMemo<ChartConfiguration>(() => {
    const mc = dash?.charts.mode_counts || { bus: 0, train: 0, flight: 0 };
    const textColor = darkMode ? '#CBD5E1' : '#475569';
    return {
      type: 'doughnut',
      data: {
        labels: ['Bus', 'Train', 'Flight'],
        datasets: [
          {
            data: [mc.bus, mc.train, mc.flight],
            backgroundColor: ['#0A2558', '#1D4ED8', '#F97316'],
            borderWidth: 0,
          },
        ],
      },
      options: {
        responsive: true,
        maintainAspectRatio: false,
        plugins: {
          legend: { position: 'bottom', labels: { color: textColor, font: { family: 'DM Sans', size: 12 } } },
        },
      },
    };
  }, [dash, darkMode]);

  const statusBarConfig = useMemo<ChartConfiguration>(() => {
    const sb = dash?.charts.status_breakdown || {};
    const labels = Object.keys(sb);
    const values = Object.values(sb);
    const textColor = darkMode ? '#CBD5E1' : '#475569';
    const gridColor = darkMode ? 'rgba(148,163,184,0.12)' : 'rgba(15,23,42,0.08)';
    return {
      type: 'bar',
      data: {
        labels: labels.length ? labels : ['No Bookings Yet'],
        datasets: [
          {
            label: 'Bookings',
            data: values.length ? values : [0],
            backgroundColor: '#0A2558',
            borderRadius: 6,
          },
        ],
      },
      options: {
        indexAxis: 'y',
        responsive: true,
        maintainAspectRatio: false,
        plugins: { legend: { display: false } },
        scales: {
          x: { beginAtZero: true, ticks: { color: textColor, stepSize: 1, font: { family: 'Outfit' } }, grid: { color: gridColor } },
          y: { ticks: { color: textColor, font: { family: 'Outfit', size: 11, weight: 600 } }, grid: { display: false } },
        },
      },
    };
  }, [dash, darkMode]);

  if (!user || user.role !== 'admin') {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center space-y-4">
        <div className="w-12 h-12 mx-auto rounded-xl bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 flex items-center justify-center">
          <ShieldAlert className="w-6 h-6" />
        </div>
        <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
          Administrator Access Required
        </h1>
        <p className="text-sm text-slate-600 dark:text-slate-400">
          This operations console is protected by server-side RBAC. Sign in with an Administrator account—or use the
          one-time First-Run Admin Setup tab on the login screen if no administrator has been claimed yet.
        </p>
        <button
          type="button"
          onClick={() => onNavigate('admin-login')}
          className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
        >
          Go to Administrator Portal Login
        </button>
      </div>
    );
  }

  const handleToggleUser = async (targetId: number, nextActive: boolean) => {
    try {
      await api.toggleAdminUserStatus(targetId, nextActive);
      onNotify('success', `User #${targetId} ${nextActive ? 'activated' : 'deactivated'}.`);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to update user status.');
    }
  };

  const handleCreateSchedule = async (e: React.FormEvent) => {
    e.preventDefault();
    try {
      const res = await api.createAdminDemoSchedule({
        mode: schedMode,
        route_id: schedRouteId,
        journey_date: schedDate,
        departure_time: schedDep,
        arrival_time: schedArr,
        duration_mins: 360,
        base_fare: Number(schedFare),
      });
      onNotify('success', res.message);
      await loadAll();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not add demo schedule.');
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8"
    >
      {/* Branded Administrator Command Header */}
      <div className="rounded-2xl bg-gradient-to-br from-[#07193D] via-[#0A2558] to-slate-950 text-white p-6 sm:p-8 shadow-lg shadow-slate-950/25 flex flex-col sm:flex-row sm:items-center justify-between gap-5">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center gap-3">
            <TripSphereLogo className="h-10 w-auto" />
            <span className="text-xs font-semibold text-orange-400">Administrator Console</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight">
            Platform Operations &amp; Analytics
          </h1>
          <p className="text-xs text-blue-100/80">
            Signed in as {user.full_name} ({user.email}) · Full database, schedule, provider &amp; audit control
          </p>
        </div>
        <button
          type="button"
          onClick={() => void loadAll()}
          disabled={loading}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition-colors cursor-pointer self-start sm:self-center"
        >
          <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
          Refresh Live Data
        </button>
      </div>

      {/* Animated KPI Grid */}
      <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
        {[
          { label: 'Total Users', value: dash?.kpis.total_users ?? 0, tone: 'text-[#0A2558] dark:text-white' },
          { label: 'Total Bookings', value: dash?.kpis.total_bookings ?? 0, tone: 'text-blue-700 dark:text-blue-400' },
          { label: 'Bus Bookings', value: dash?.kpis.bus_bookings ?? 0, tone: 'text-slate-900 dark:text-white' },
          { label: 'Train Bookings', value: dash?.kpis.train_bookings ?? 0, tone: 'text-slate-900 dark:text-white' },
          { label: 'Flight Bookings', value: dash?.kpis.flight_bookings ?? 0, tone: 'text-slate-900 dark:text-white' },
          {
            label: 'Verified Volume',
            value: `₹${(dash?.kpis.verified_payment_volume ?? 0).toLocaleString('en-IN')}`,
            tone: 'text-orange-600 dark:text-orange-400',
          },
        ].map((k, idx) => (
          <motion.div
            key={k.label}
            initial={{ opacity: 0, y: 10 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ duration: 0.2, delay: idx * 0.03 }}
            whileHover={{ y: -2 }}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-4 shadow-xs hover:border-blue-400/70 transition-all"
          >
            <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">{k.label}</p>
            <p className={`mt-1.5 text-2xl font-num font-extrabold ${k.tone}`}>{k.value}</p>
          </motion.div>
        ))}
      </div>

      {/* Section Tabs */}
      <div className="flex flex-wrap items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg w-fit text-xs">
        {(
          [
            { id: 'overview', label: 'Analytics Charts' },
            { id: 'users', label: `Users (${usersList.length})` },
            { id: 'bookings', label: `Bookings (${bookingsList.length})` },
            { id: 'schedules', label: 'Demo Schedules' },
            { id: 'providers', label: 'Provider APIs' },
            { id: 'audit', label: 'Audit Logs' },
          ] as const
        ).map((t) => (
          <button
            key={t.id}
            type="button"
            onClick={() => setTab(t.id)}
            className={`px-3.5 py-2 rounded-md font-semibold transition-colors whitespace-nowrap cursor-pointer ${
              tab === t.id
                ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            {t.label}
          </button>
        ))}
      </div>

      {/* Overview Charts Tab */}
      {tab === 'overview' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          <div className="lg:col-span-8 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-4">
              7-Day Bookings &amp; Verified Payment Revenue
            </h2>
            <ChartCanvas config={trendChartConfig} heightClass="h-72" />
          </div>
          <div className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
            <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white mb-4">
              Bookings by Transport Mode
            </h2>
            <ChartCanvas config={modeDoughnutConfig} heightClass="h-72" />
          </div>
          <div className="lg:col-span-12 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6">
            <div className="flex flex-wrap items-center justify-between gap-2 mb-4">
              <h2 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Booking Status Breakdown
              </h2>
              <p className="text-xs font-mono text-slate-500 dark:text-slate-400">
                Verified Payments: {dash?.kpis.verified_payments_count ?? 0} · Failed Payments:{' '}
                {dash?.kpis.failed_payments_count ?? 0}
              </p>
            </div>
            <ChartCanvas config={statusBarConfig} heightClass="h-52" />
          </div>
        </div>
      )}

      {/* Users Management Tab */}
      {tab === 'users' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">User</th>
                <th className="py-3 px-4 font-semibold">Role</th>
                <th className="py-3 px-4 font-semibold">Mobile</th>
                <th className="py-3 px-4 font-semibold text-right">Bookings</th>
                <th className="py-3 px-4 font-semibold">Status</th>
                <th className="py-3 px-4 font-semibold text-right">Action</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {usersList.map((u) => (
                <tr key={u.id}>
                  <td className="py-3 px-4">
                    <p className="font-semibold text-slate-900 dark:text-white">{u.full_name}</p>
                    <p className="text-slate-500">{u.email}</p>
                  </td>
                  <td className="py-3 px-4 uppercase font-mono">{u.role}</td>
                  <td className="py-3 px-4 font-mono">{u.mobile_number}</td>
                  <td className="py-3 px-4 font-mono tabular-num text-right">{u.booking_count}</td>
                  <td className="py-3 px-4 font-semibold">
                    <span className={u.is_active ? 'text-emerald-700 dark:text-emerald-400' : 'text-red-700 dark:text-red-400'}>
                      {u.is_active ? 'Active' : 'Suspended'}
                    </span>
                  </td>
                  <td className="py-3 px-4 text-right">
                    {u.id !== user.id && (
                      <button
                        type="button"
                        onClick={() => void handleToggleUser(u.id, !u.is_active)}
                        className="px-3 py-1.5 rounded-md border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 font-semibold hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer"
                      >
                        {u.is_active ? 'Suspend' : 'Reactivate'}
                      </button>
                    )}
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Bookings Management Tab */}
      {tab === 'bookings' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Reference</th>
                <th className="py-3 px-4 font-semibold">Customer</th>
                <th className="py-3 px-4 font-semibold">Corridor</th>
                <th className="py-3 px-4 font-semibold">Mode / Date</th>
                <th className="py-3 px-4 font-semibold">Booking / Payment</th>
                <th className="py-3 px-4 font-semibold text-right">Total</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {bookingsList.length === 0 ? (
                <tr>
                  <td colSpan={6} className="py-8 text-center text-slate-500">
                    No bookings recorded yet.
                  </td>
                </tr>
              ) : (
                bookingsList.map((b) => (
                  <tr key={b.id}>
                    <td className="py-3 px-4 font-mono font-semibold text-slate-900 dark:text-white">
                      {b.booking_reference}
                    </td>
                    <td className="py-3 px-4">
                      <p className="font-medium text-slate-900 dark:text-white">{b.customer_name}</p>
                      <p className="text-slate-500">{b.customer_email}</p>
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {b.origin_code} → {b.destination_code}
                    </td>
                    <td className="py-3 px-4 font-mono">
                      {b.mode.toUpperCase()} · {b.journey_date}
                    </td>
                    <td className="py-3 px-4">
                      <span className="font-semibold text-slate-900 dark:text-white">{b.booking_status}</span>
                      <span className="text-slate-400"> / </span>
                      <span className="text-slate-600 dark:text-slate-300">{b.payment_status}</span>
                    </td>
                    <td className="py-3 px-4 font-mono tabular-num font-semibold text-right text-slate-900 dark:text-white">
                      ₹{b.total_fare.toLocaleString('en-IN')}
                    </td>
                  </tr>
                ))
              )}
            </tbody>
          </table>
        </div>
      )}

      {/* Demo Schedules Tab */}
      {tab === 'schedules' && (
        <form
          onSubmit={handleCreateSchedule}
          className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 max-w-2xl space-y-4"
        >
          <div className="flex items-center gap-2">
            <Plus className="w-4 h-4 text-blue-700 dark:text-blue-400" />
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
              Add DEMO Schedule to Database
            </h2>
          </div>
          <p className="text-xs text-slate-500 dark:text-slate-400">
            New bus schedules automatically generate a full 28-seat lower &amp; upper deck seat map in the `seats` table.
          </p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Mode</label>
              <select
                value={schedMode}
                onChange={(e) => setSchedMode(e.target.value as TransportMode)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                <option value="bus">Bus</option>
                <option value="train">Train</option>
                <option value="flight">Flight</option>
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Corridor</label>
              <select
                value={schedRouteId}
                onChange={(e) => setSchedRouteId(Number(e.target.value))}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              >
                {filteredRoutesForMode.map((r) => (
                  <option key={r.id} value={r.id}>
                    {r.origin_name} ({r.origin_code}) → {r.destination_name} ({r.destination_code})
                  </option>
                ))}
              </select>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Journey Date</label>
              <input
                type="date"
                required
                value={schedDate}
                onChange={(e) => setSchedDate(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Base Fare (₹)</label>
              <input
                type="number"
                required
                min={100}
                value={schedFare}
                onChange={(e) => setSchedFare(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Departure Time</label>
              <input
                required
                value={schedDep}
                onChange={(e) => setSchedDep(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Arrival Time</label>
              <input
                required
                value={schedArr}
                onChange={(e) => setSchedArr(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-mono text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <button
            type="submit"
            className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
          >
            Create DEMO Schedule
          </button>
        </form>
      )}

      {/* Provider API Status & Sanitized API Logs */}
      {tab === 'providers' && (
        <div className="space-y-6">
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {(dash?.providers || []).map((p) => (
              <div
                key={p.provider_name}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5"
              >
                <div className="flex items-center justify-between text-xs">
                  <span className="uppercase font-mono text-slate-500">{p.category}</span>
                  <span
                    className={`font-semibold ${
                      p.mode === 'LIVE'
                        ? 'text-emerald-700 dark:text-emerald-400'
                        : 'text-amber-700 dark:text-amber-400'
                    }`}
                  >
                    {p.mode} MODE
                  </span>
                </div>
                <h3 className="mt-1.5 text-sm font-display font-bold text-slate-900 dark:text-white">
                  {p.provider_name}
                </h3>
                <p className="mt-1.5 text-xs text-slate-600 dark:text-slate-400 leading-relaxed">{p.message}</p>
                <div className="mt-3 pt-2.5 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between gap-2 text-[11px] font-mono text-slate-500">
                  <span className="truncate">{p.demo_key_label || 'DEMO_SANDBOX_KEY'}</span>
                  <span className="shrink-0">{p.rate_limit_remaining}/min</span>
                </div>
              </div>
            ))}
          </div>

          <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
            <div className="px-5 py-3.5 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                Recent API Integration Logs (Secrets Redacted)
              </h3>
            </div>
            <table className="w-full text-left text-xs">
              <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
                <tr>
                  <th className="py-2.5 px-4">Provider</th>
                  <th className="py-2.5 px-4">Endpoint</th>
                  <th className="py-2.5 px-4">Mode</th>
                  <th className="py-2.5 px-4">HTTP</th>
                  <th className="py-2.5 px-4">Latency</th>
                  <th className="py-2.5 px-4">Summary</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                {(dash?.api_logs || []).map((log) => (
                  <tr key={log.id}>
                    <td className="py-2.5 px-4 font-semibold text-slate-900 dark:text-white">{log.provider_name}</td>
                    <td className="py-2.5 px-4 font-mono">{log.endpoint}</td>
                    <td className="py-2.5 px-4 font-mono">{log.request_mode}</td>
                    <td className="py-2.5 px-4 font-mono">{log.http_status}</td>
                    <td className="py-2.5 px-4 font-mono tabular-num">{log.latency_ms} ms</td>
                    <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{log.message}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>
      )}

      {/* Audit Logs Tab */}
      {tab === 'audit' && (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-x-auto">
          <table className="w-full text-left text-xs">
            <thead className="bg-slate-50 dark:bg-slate-950/60 border-b border-slate-200 dark:border-slate-800 text-slate-500">
              <tr>
                <th className="py-3 px-4 font-semibold">Timestamp</th>
                <th className="py-3 px-4 font-semibold">Actor</th>
                <th className="py-3 px-4 font-semibold">Action</th>
                <th className="py-3 px-4 font-semibold">Entity</th>
                <th className="py-3 px-4 font-semibold">Details</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
              {(dash?.audit_logs || []).map((a) => (
                <tr key={a.id}>
                  <td className="py-2.5 px-4 font-mono text-slate-500 whitespace-nowrap">{a.created_at}</td>
                  <td className="py-2.5 px-4">
                    <span className="font-medium text-slate-900 dark:text-white">
                      {a.actor_email || a.actor_role}
                    </span>
                  </td>
                  <td className="py-2.5 px-4 font-mono font-semibold text-blue-700 dark:text-blue-400">{a.action}</td>
                  <td className="py-2.5 px-4 font-mono">
                    {a.entity_type}#{a.entity_id || '-'}
                  </td>
                  <td className="py-2.5 px-4 text-slate-600 dark:text-slate-400">{a.details}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </motion.div>
  );
};
