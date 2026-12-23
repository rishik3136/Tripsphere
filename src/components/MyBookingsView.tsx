import React, { useEffect, useState } from 'react';
import { motion } from 'motion/react';
import { Download, LayoutGrid, ShieldCheck, Table2, XCircle } from 'lucide-react';
import { api } from '../api/client';
import { TripSphereLogo } from './Navbar';
import type { AppView, BookingDetail, User } from '../types';

interface MyBookingsViewProps {
  user: User | null;
  onNavigate: (view: AppView) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export const MyBookingsView: React.FC<MyBookingsViewProps> = ({ user, onNavigate, onNotify }) => {
  const [bookings, setBookings] = useState<BookingDetail[]>([]);
  const [loading, setLoading] = useState(false);
  const [filter, setFilter] = useState<'all' | 'confirmed' | 'pending' | 'cancelled'>('all');
  const [viewMode, setViewMode] = useState<'cards' | 'table'>('cards');
  const [cancelTarget, setCancelTarget] = useState<BookingDetail | null>(null);
  const [cancelReason, setCancelReason] = useState('Change in travel plans');
  const [busyId, setBusyId] = useState<number | null>(null);

  const loadBookings = async () => {
    if (!user) return;
    setLoading(true);
    try {
      const res = await api.getBookingHistory();
      setBookings(res.bookings);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to load booking history.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    void loadBookings();
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [user]);

  const handleConfirmCancel = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!cancelTarget) return;
    setBusyId(cancelTarget.id);
    try {
      const res = await api.cancelBooking(cancelTarget.id, cancelReason);
      onNotify(
        'success',
        res.refund_ref
          ? `Cancelled. Refund ${res.refund_ref} (₹${res.refundable_amount.toLocaleString('en-IN')}) processed in sandbox.`
          : res.message
      );
      setCancelTarget(null);
      await loadBookings();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not cancel booking.');
    } finally {
      setBusyId(null);
    }
  };

  const handleQuickPayVerify = async (booking: BookingDetail) => {
    setBusyId(booking.id);
    try {
      const init = await api.initiatePayment(booking.id, 'SANDBOX_UPI_LINK');
      const res = await api.verifyPayment({
        transaction_ref: init.transaction_ref,
        gateway_signature: init.gateway_signature,
        simulate_outcome: 'VERIFIED',
      });
      onNotify('success', res.provider_notice || 'Payment verified.');
      await loadBookings();
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setBusyId(null);
    }
  };

  if (!user) {
    return (
      <motion.div
        initial={{ opacity: 0, y: 10 }}
        animate={{ opacity: 1, y: 0 }}
        className="max-w-2xl mx-auto px-4 py-16 text-center"
      >
        <div className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-8 sm:p-10 shadow-sm space-y-5">
          <TripSphereLogo className="h-14 w-auto" />
          <div>
            <h1 className="text-2xl font-display font-bold text-slate-900 dark:text-white">
              Sign in to view your bookings
            </h1>
            <p className="mt-2 text-sm text-slate-600 dark:text-slate-400">
              Your confirmed itineraries, PDF e-tickets, payment references, and cancellation history are protected behind
              JWT authentication.
            </p>
          </div>
          <div className="flex justify-center gap-3 pt-1">
            <button
              type="button"
              onClick={() => onNavigate('login')}
              className="px-5 py-2.5 rounded-lg bg-[#0A2558] hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer transition-colors"
            >
              Sign In
            </button>
            <button
              type="button"
              onClick={() => onNavigate('register')}
              className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
            >
              Create Account
            </button>
          </div>
        </div>
      </motion.div>
    );
  }

  const filtered = bookings.filter((b) => {
    if (filter === 'confirmed') return b.booking_status === 'CONFIRMED' || b.booking_status === 'DEMO_CONFIRMED';
    if (filter === 'pending') return b.booking_status === 'PENDING_PAYMENT';
    if (filter === 'cancelled') return b.booking_status === 'CANCELLED' || b.booking_status === 'PAYMENT_FAILED';
    return true;
  });

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-10"
    >
      <div className="rounded-2xl bg-gradient-to-br from-[#07193D] via-[#0A2558] to-[#12397D] text-white p-6 sm:p-7 mb-8 flex flex-col lg:flex-row lg:items-center justify-between gap-5 shadow-lg shadow-blue-950/20">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <TripSphereLogo className="h-9 w-auto" />
            <span className="text-xs font-semibold text-orange-300">Traveler Ledger</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight">
            My Bookings &amp; E-Tickets
          </h1>
        </div>

        <div className="flex flex-wrap items-center gap-2.5">
          <div className="inline-flex items-center gap-1 p-1 bg-white/10 border border-white/15 rounded-lg text-xs">
            <button
              type="button"
              onClick={() => setViewMode('cards')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                viewMode === 'cards'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-blue-100 hover:text-white hover:bg-white/10'
              }`}
            >
              <LayoutGrid className="w-3.5 h-3.5" />
              Cards
            </button>
            <button
              type="button"
              onClick={() => setViewMode('table')}
              className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer ${
                viewMode === 'table'
                  ? 'bg-orange-500 text-white shadow-xs'
                  : 'text-blue-100 hover:text-white hover:bg-white/10'
              }`}
            >
              <Table2 className="w-3.5 h-3.5" />
              Table
            </button>
          </div>

          <div className="inline-flex items-center gap-1 p-1 bg-white/10 border border-white/15 rounded-lg text-xs">
            {(
              [
                { id: 'all', label: `All (${bookings.length})` },
                { id: 'confirmed', label: 'Confirmed' },
                { id: 'pending', label: 'Pending Payment' },
                { id: 'cancelled', label: 'Cancelled' },
              ] as const
            ).map((t) => (
              <button
                key={t.id}
                type="button"
                onClick={() => setFilter(t.id)}
                className={`px-3 py-1.5 rounded-md font-medium transition-colors whitespace-nowrap cursor-pointer ${
                  filter === t.id
                    ? 'bg-white text-[#0A2558] font-semibold shadow-xs'
                    : 'text-blue-100 hover:text-white hover:bg-white/10'
                }`}
              >
                {t.label}
              </button>
            ))}
          </div>
        </div>
      </div>

      {loading ? (
        <div className="space-y-4">
          {[1, 2].map((i) => (
            <div
              key={i}
              className="h-40 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
            />
          ))}
        </div>
      ) : filtered.length === 0 ? (
        <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-12 text-center">
          <p className="text-base font-display font-semibold text-slate-900 dark:text-white">
            No bookings in this category yet.
          </p>
          <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
            Search Buses, Trains, or Flights to create your first reservation.
          </p>
          <div className="mt-5 flex justify-center gap-3">
            <button
              type="button"
              onClick={() => onNavigate('bus')}
              className="px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold cursor-pointer"
            >
              Search Buses
            </button>
            <button
              type="button"
              onClick={() => onNavigate('train')}
              className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
            >
              Search Trains
            </button>
          </div>
        </div>
      ) : viewMode === 'table' ? (
        <motion.div
          initial={{ opacity: 0, y: 10 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22 }}
          className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-xs"
        >
          <div className="overflow-x-auto">
            <table className="w-full text-left border-collapse text-sm">
              <thead>
                <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
                  <th className="py-3.5 px-5">Reference</th>
                  <th className="py-3.5 px-4">Corridor &amp; Carrier</th>
                  <th className="py-3.5 px-4">Date &amp; Time</th>
                  <th className="py-3.5 px-4">Status</th>
                  <th className="py-3.5 px-4 text-right">Total Fare</th>
                  <th className="py-3.5 px-5 text-right">Actions</th>
                </tr>
              </thead>
              <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                {filtered.map((b, idx) => {
                  const isConfirmed = b.booking_status === 'CONFIRMED' || b.booking_status === 'DEMO_CONFIRMED';
                  const isPending = b.booking_status === 'PENDING_PAYMENT';
                  const statusTone = isConfirmed
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : isPending
                    ? 'text-amber-700 dark:text-amber-400'
                    : 'text-red-700 dark:text-red-400';

                  return (
                    <motion.tr
                      key={b.id}
                      initial={{ opacity: 0, y: 6 }}
                      animate={{ opacity: 1, y: 0 }}
                      transition={{ duration: 0.2, delay: Math.min(idx * 0.04, 0.24) }}
                      className="hover:bg-blue-50/40 dark:hover:bg-blue-950/20 transition-colors"
                    >
                      <td className="py-4 px-5 whitespace-nowrap">
                        <p className="font-num font-bold text-slate-900 dark:text-white">{b.booking_reference}</p>
                        <p className="text-[11px] uppercase text-slate-500">{b.mode}</p>
                      </td>
                      <td className="py-4 px-4">
                        <p className="font-display font-bold text-slate-900 dark:text-white">
                          {b.origin_name} → {b.destination_name}
                        </p>
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          {b.carrier_title} · {b.passenger_count} pax
                        </p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <p className="font-num font-semibold text-slate-900 dark:text-white">{b.journey_date}</p>
                        <p className="text-xs font-num text-slate-500">
                          {b.departure_time} → {b.arrival_time}
                        </p>
                      </td>
                      <td className="py-4 px-4 whitespace-nowrap">
                        <p className={`text-xs font-semibold ${statusTone}`}>{b.booking_status}</p>
                        <p className="text-[11px] text-slate-500">{b.payment_status}</p>
                      </td>
                      <td className="py-4 px-4 text-right whitespace-nowrap font-num font-extrabold text-base text-slate-900 dark:text-white">
                        ₹{b.total_fare.toLocaleString('en-IN')}
                      </td>
                      <td className="py-4 px-5 text-right whitespace-nowrap">
                        <div className="inline-flex items-center gap-2">
                          {isPending && (
                            <button
                              type="button"
                              disabled={busyId === b.id}
                              onClick={() => void handleQuickPayVerify(b)}
                              className="px-3 py-1.5 rounded-lg bg-emerald-700 text-white text-xs font-semibold cursor-pointer"
                            >
                              Verify Pay
                            </button>
                          )}
                          {isConfirmed && (
                            <button
                              type="button"
                              onClick={() =>
                                void api
                                  .downloadTicketPdf(b.id, b.booking_reference)
                                  .catch((e) => onNotify('error', e.message))
                              }
                              className="inline-flex items-center gap-1 px-3 py-1.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                            >
                              <Download className="w-3.5 h-3.5" />
                              PDF
                            </button>
                          )}
                          {(isConfirmed || isPending) && (
                            <button
                              type="button"
                              onClick={() => setCancelTarget(b)}
                              className="px-3 py-1.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 text-xs font-semibold cursor-pointer"
                            >
                              Cancel
                            </button>
                          )}
                        </div>
                      </td>
                    </motion.tr>
                  );
                })}
              </tbody>
            </table>
          </div>
        </motion.div>
      ) : (
        <div className="space-y-4">
          {filtered.map((b, idx) => {
            const isConfirmed = b.booking_status === 'CONFIRMED' || b.booking_status === 'DEMO_CONFIRMED';
            const isPending = b.booking_status === 'PENDING_PAYMENT';
            const statusTone = isConfirmed
              ? 'text-emerald-700 dark:text-emerald-400'
              : isPending
              ? 'text-amber-700 dark:text-amber-400'
              : 'text-red-700 dark:text-red-400';

            return (
              <motion.article
                key={b.id}
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.22, delay: Math.min(idx * 0.04, 0.24) }}
                whileHover={{ y: -2 }}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs hover:border-blue-500/60 transition-all"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-4 border-b border-slate-100 dark:border-slate-800">
                  <div>
                    <div className="flex flex-wrap items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                      <span className="font-num font-bold text-slate-900 dark:text-white">{b.booking_reference}</span>
                      <span aria-hidden="true">·</span>
                      <span className="uppercase font-semibold">{b.mode}</span>
                      <span aria-hidden="true">·</span>
                      <span>{b.provider_mode} Provider</span>
                      <span aria-hidden="true">·</span>
                      <span className={`font-semibold ${statusTone}`}>{b.booking_status}</span>
                    </div>
                    <h2 className="mt-1.5 text-lg font-display font-bold text-slate-900 dark:text-white">
                      {b.origin_name} ({b.origin_code}) → {b.destination_name} ({b.destination_code})
                    </h2>
                    <p className="text-xs text-slate-600 dark:text-slate-400 mt-0.5">
                      {b.carrier_title} · <span className="font-num font-medium">{b.journey_date}</span> ·{' '}
                      <span className="font-num font-medium">
                        {b.departure_time} → {b.arrival_time}
                      </span>{' '}
                      · Class: {b.travel_class}
                    </p>
                  </div>

                  <div className="text-right">
                    <p className="text-2xl font-num font-extrabold text-slate-900 dark:text-white">
                      ₹{b.total_fare.toLocaleString('en-IN')}
                    </p>
                    <p className="text-xs text-slate-500 dark:text-slate-400">Payment: {b.payment_status}</p>
                    {b.provider_booking_ref && (
                      <p className="text-[11px] font-num text-slate-500 mt-0.5">{b.provider_booking_ref}</p>
                    )}
                  </div>
                </div>

                {/* Passengers & Actions */}
                <div className="mt-4 flex flex-col md:flex-row md:items-center justify-between gap-4">
                  <div className="text-xs text-slate-600 dark:text-slate-300 space-y-1">
                    <p className="font-semibold text-slate-900 dark:text-white">
                      Passengers ({b.passenger_count}):{' '}
                      <span className="font-normal">
                        {b.passengers
                          .map((p) => `${p.full_name} (${p.seat_number || b.travel_class})`)
                          .join(', ')}
                      </span>
                    </p>
                    <p className="text-slate-500 dark:text-slate-400">
                      Boarding: {b.boarding_point || 'Main Terminal'} · Dropping: {b.dropping_point || 'Arrival Terminal'}
                    </p>
                    {b.cancellation && (
                      <p className="text-red-700 dark:text-red-400 font-medium">
                        Cancelled: {b.cancellation.reason}
                        {b.cancellation.refund_ref
                          ? ` · Refund ${b.cancellation.refund_ref} (₹${b.cancellation.refundable_amount.toLocaleString('en-IN')})`
                          : ''}
                      </p>
                    )}
                  </div>

                  <div className="flex flex-wrap items-center gap-2.5 shrink-0">
                    {isPending && (
                      <button
                        type="button"
                        disabled={busyId === b.id}
                        onClick={() => void handleQuickPayVerify(b)}
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-xs font-semibold cursor-pointer"
                      >
                        <ShieldCheck className="w-3.5 h-3.5" />
                        Verify Sandbox Payment
                      </button>
                    )}
                    {isConfirmed && (
                      <button
                        type="button"
                        onClick={() =>
                          void api
                            .downloadTicketPdf(b.id, b.booking_reference)
                            .catch((e) => onNotify('error', e.message))
                        }
                        className="inline-flex items-center gap-1.5 px-4 py-2 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                      >
                        <Download className="w-3.5 h-3.5" />
                        Download PDF Ticket
                      </button>
                    )}
                    {(isConfirmed || isPending) && (
                      <button
                        type="button"
                        onClick={() => setCancelTarget(b)}
                        className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/30 text-xs font-semibold cursor-pointer"
                      >
                        <XCircle className="w-3.5 h-3.5" />
                        Cancel Booking
                      </button>
                    )}
                  </div>
                </div>
              </motion.article>
            );
          })}
        </div>
      )}

      {/* Cancellation Confirmation Modal */}
      {cancelTarget && (
        <div
          role="dialog"
          aria-modal="true"
          className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-xs flex items-center justify-center p-4"
        >
          <motion.form
            initial={{ opacity: 0, scale: 0.96 }}
            animate={{ opacity: 1, scale: 1 }}
            transition={{ duration: 0.16 }}
            onSubmit={handleConfirmCancel}
            className="w-full max-w-md bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-4"
          >
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              Cancel Booking <span className="font-num">{cancelTarget.booking_reference}</span>
            </h2>
            <p className="text-sm text-slate-600 dark:text-slate-400">
              {cancelTarget.payment_status === 'VERIFIED'
                ? `A 15% cancellation fee (₹${(cancelTarget.total_fare * 0.15).toFixed(2)}) applies. ₹${(
                    cancelTarget.total_fare * 0.85
                  ).toFixed(2)} will be queued for sandbox refund and seats will be released immediately.`
                : 'This unpaid reservation will be cancelled and held seats will be released immediately.'}
            </p>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                Reason for Cancellation
              </label>
              <input
                required
                value={cancelReason}
                onChange={(e) => setCancelReason(e.target.value)}
                className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div className="flex justify-end gap-2.5 pt-2">
              <button
                type="button"
                onClick={() => setCancelTarget(null)}
                className="px-4 py-2 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-700 dark:text-slate-200 cursor-pointer"
              >
                Keep Booking
              </button>
              <button
                type="submit"
                disabled={busyId === cancelTarget.id}
                className="px-4 py-2 rounded-lg bg-red-700 hover:bg-red-800 text-white text-xs font-semibold cursor-pointer"
              >
                Confirm Cancellation
              </button>
            </div>
          </motion.form>
        </div>
      )}
    </motion.div>
  );
};
