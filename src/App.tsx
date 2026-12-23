import React, { useEffect, useState } from 'react';
import { CheckCircle2, X, AlertCircle, Phone, Mail, MapPin, ShieldCheck, Clock, CreditCard } from 'lucide-react';
import { api, setAuthToken } from './api/client';
import type { AppView, LocationOption, PopularRoute, SearchPrefill, TransportMode, User } from './types';
import { Navbar, TripSphereLogo } from './components/Navbar';
import { LandingPage } from './components/LandingPage';
import { SearchBookingView } from './components/SearchBookingView';
import { AuthViews } from './components/AuthViews';
import { MyBookingsView } from './components/MyBookingsView';
import { CustomerDashboard } from './components/CustomerDashboard';
import { AdminDashboard } from './components/AdminDashboard';
import { AboutPage, ContactPage, ProfileView } from './components/ProfileAndInfoViews';

export default function App() {
  const [view, setView] = useState<AppView>('home');
  const [user, setUser] = useState<User | null>(null);
  const [darkMode, setDarkMode] = useState(false);
  const [popularRoutes, setPopularRoutes] = useState<PopularRoute[]>([]);
  const [locations, setLocations] = useState<Record<TransportMode, LocationOption[]>>({
    bus: [],
    train: [],
    flight: [],
  });
  const [searchPrefill, setSearchPrefill] = useState<SearchPrefill | null>(null);
  const [toast, setToast] = useState<{ kind: 'success' | 'error'; text: string } | null>(null);

  // Synchronize light/dark class on <html>
  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
    } else {
      root.classList.remove('dark');
    }
  }, [darkMode]);

  // Fetch initial popular routes & locations catalog from Python backend
  useEffect(() => {
    api
      .getPopularRoutes()
      .then((res) => {
        setPopularRoutes(res.routes);
        setLocations(res.locations);
      })
      .catch(() => {});
  }, []);

  // Auto-dismiss notifications
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), 5000);
    return () => clearTimeout(timer);
  }, [toast]);

  const notify = (kind: 'success' | 'error', text: string) => {
    setToast({ kind, text });
  };

  const handleNavigate = (nextView: AppView) => {
    setView(nextView);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleSearchSubmit = (prefill: SearchPrefill) => {
    setSearchPrefill(prefill);
    setView(prefill.mode);
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const handleLogout = async () => {
    try {
      await api.logout();
    } catch {
      // Clear local session regardless
    }
    setAuthToken(null);
    setUser(null);
    notify('success', 'You have been signed out.');
    handleNavigate('home');
  };

  return (
    <div className="min-h-screen flex flex-col bg-slate-50 dark:bg-[#0B1120] text-slate-900 dark:text-slate-100 transition-colors">
      <Navbar
        currentView={view}
        user={user}
        darkMode={darkMode}
        onNavigate={handleNavigate}
        onToggleTheme={() => setDarkMode((prev) => !prev)}
        onLogout={() => void handleLogout()}
      />

      {/* Accessible Global Notification Banner */}
      {toast && (
        <div
          role="status"
          aria-live="polite"
          className="fixed bottom-5 right-5 z-50 max-w-md bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 shadow-xl rounded-xl p-4 flex items-start gap-3"
        >
          {toast.kind === 'success' ? (
            <CheckCircle2 className="w-5 h-5 text-emerald-600 dark:text-emerald-400 shrink-0 mt-0.5" />
          ) : (
            <AlertCircle className="w-5 h-5 text-red-600 dark:text-red-400 shrink-0 mt-0.5" />
          )}
          <p className="text-sm text-slate-800 dark:text-slate-100 leading-snug">{toast.text}</p>
          <button
            type="button"
            onClick={() => setToast(null)}
            aria-label="Dismiss notification"
            className="text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 cursor-pointer"
          >
            <X className="w-4 h-4" />
          </button>
        </div>
      )}

      {/* Main Content Viewport */}
      <main className="flex-1">
        {view === 'home' && (
          <LandingPage
            popularRoutes={popularRoutes}
            locations={locations}
            onSearchSubmit={handleSearchSubmit}
            onNavigate={handleNavigate}
          />
        )}

        {(view === 'bus' || view === 'train' || view === 'flight') && (
          <SearchBookingView
            mode={view}
            locations={locations}
            prefill={searchPrefill}
            user={user}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}

        {(view === 'login' || view === 'register' || view === 'admin-login') && (
          <AuthViews
            mode={view}
            onAuthenticated={(authedUser, nextView) => {
              setUser(authedUser);
              handleNavigate(nextView || (authedUser.role === 'admin' ? 'admin' : 'dashboard'));
            }}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}

        {view === 'my-bookings' && (
          <MyBookingsView user={user} onNavigate={handleNavigate} onNotify={notify} />
        )}

        {view === 'dashboard' && (
          <CustomerDashboard
            user={user}
            darkMode={darkMode}
            onNavigate={handleNavigate}
            onSearchSubmit={handleSearchSubmit}
            onNotify={notify}
          />
        )}

        {view === 'profile' && (
          <ProfileView
            user={user}
            onUserUpdated={setUser}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}

        {view === 'admin' && (
          <AdminDashboard
            user={user}
            popularRoutes={popularRoutes}
            darkMode={darkMode}
            onNavigate={handleNavigate}
            onNotify={notify}
          />
        )}

        {view === 'about' && <AboutPage onNavigate={handleNavigate} />}
        {view === 'contact' && <ContactPage onNotify={notify} />}
      </main>

      {/* Distinctive Royal Twilight Indigo Footer */}
      <footer className="relative bg-gradient-to-br from-[#1C1438] via-[#150F2D] to-[#0D091F] dark:from-[#140E29] dark:via-[#100B22] dark:to-[#090616] text-indigo-50 border-t border-indigo-400/20">
        {/* Signature sunrise-orange to twilight-violet top accent strip */}
        <div
          aria-hidden="true"
          className="h-1 w-full bg-gradient-to-r from-orange-500 via-amber-400 to-indigo-400"
        />

        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-14 pb-10 grid grid-cols-1 md:grid-cols-12 gap-10">
          {/* Brand, Summary & Operations Hubs */}
          <div className="md:col-span-4 space-y-4">
            <button
              type="button"
              onClick={() => handleNavigate('home')}
              aria-label="TripSphere Home"
              className="inline-flex items-center cursor-pointer transition-transform duration-150 hover:scale-[1.02]"
            >
              <TripSphereLogo className="h-14 w-auto" />
            </button>
            <p className="text-xs sm:text-[13px] text-indigo-100/80 leading-relaxed max-w-sm">
              TripSphere is a unified Bus, Train &amp; Flight booking platform built on a Python REST backend,
              normalized 20-table SQL schema, transactional seat locking, sandbox payment verification, and instant PDF
              e-tickets.
            </p>
            <div className="pt-1 space-y-2 text-xs text-indigo-200/85">
              <div className="flex items-start gap-2">
                <MapPin className="w-3.5 h-3.5 text-amber-400 shrink-0 mt-0.5" />
                <span>HITEC City, Hyderabad &amp; Indiranagar, Bengaluru, India</span>
              </div>
              <div className="flex items-start gap-2">
                <ShieldCheck className="w-3.5 h-3.5 text-emerald-400 shrink-0 mt-0.5" />
                <span>HMAC-verified sandbox payments · Zero raw card or PIN storage</span>
              </div>
            </div>
          </div>

          {/* Popular Corridors (Direct Search Launchers) */}
          <div className="md:col-span-2 space-y-3 text-xs">
            <p className="font-semibold text-amber-300 tracking-wide">Top Corridors</p>
            <div className="flex flex-col items-start gap-2 text-indigo-100/85">
              <button
                type="button"
                onClick={() =>
                  handleSearchSubmit({
                    mode: 'bus',
                    origin: 'Hyderabad',
                    destination: 'Bengaluru',
                    date: new Date().toISOString().split('T')[0],
                    passengers: 1,
                  })
                }
                className="hover:text-orange-300 transition-colors cursor-pointer text-left"
              >
                Hyderabad → Bengaluru Bus
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSearchSubmit({
                    mode: 'bus',
                    origin: 'Bengaluru',
                    destination: 'Goa',
                    date: new Date().toISOString().split('T')[0],
                    passengers: 1,
                  })
                }
                className="hover:text-orange-300 transition-colors cursor-pointer text-left"
              >
                Bengaluru → Goa Bus
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSearchSubmit({
                    mode: 'train',
                    origin: 'New Delhi',
                    destination: 'Jaipur',
                    date: new Date().toISOString().split('T')[0],
                    passengers: 1,
                  })
                }
                className="hover:text-orange-300 transition-colors cursor-pointer text-left"
              >
                New Delhi → Jaipur Train
              </button>
              <button
                type="button"
                onClick={() =>
                  handleSearchSubmit({
                    mode: 'flight',
                    origin: 'New Delhi',
                    destination: 'Mumbai',
                    date: new Date().toISOString().split('T')[0],
                    passengers: 1,
                  })
                }
                className="hover:text-orange-300 transition-colors cursor-pointer text-left"
              >
                New Delhi → Mumbai Flight
              </button>
            </div>
          </div>

          {/* Travel Modes & Account */}
          <div className="md:col-span-3 grid grid-cols-2 gap-6 text-xs">
            <div className="space-y-3">
              <p className="font-semibold text-amber-300 tracking-wide">Travel Modes</p>
              <div className="flex flex-col items-start gap-2 text-indigo-100/85">
                <button
                  type="button"
                  onClick={() => handleNavigate('bus')}
                  className="hover:text-orange-300 transition-colors cursor-pointer"
                >
                  Bus Booking
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('train')}
                  className="hover:text-orange-300 transition-colors cursor-pointer"
                >
                  Train Schedules
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('flight')}
                  className="hover:text-orange-300 transition-colors cursor-pointer"
                >
                  Flight Search
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('about')}
                  className="hover:text-orange-300 transition-colors cursor-pointer"
                >
                  Platform Architecture
                </button>
              </div>
            </div>

            <div className="space-y-3">
              <p className="font-semibold text-amber-300 tracking-wide">Account</p>
              <div className="flex flex-col items-start gap-2 text-indigo-100/85">
                <button
                  type="button"
                  onClick={() => handleNavigate('my-bookings')}
                  className="hover:text-orange-300 transition-colors cursor-pointer"
                >
                  My Bookings
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('dashboard')}
                  className="hover:text-orange-300 transition-colors cursor-pointer"
                >
                  Customer Dashboard
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate('login')}
                  className="hover:text-orange-300 transition-colors cursor-pointer"
                >
                  Customer Login
                </button>
                <button
                  type="button"
                  onClick={() => handleNavigate(user?.role === 'admin' ? 'admin' : 'admin-login')}
                  className="hover:text-orange-300 transition-colors cursor-pointer"
                >
                  Administrator Portal
                </button>
              </div>
            </div>
          </div>

          {/* 24/7 Support Desk & Contact Information */}
          <div className="md:col-span-3 space-y-3 text-xs text-indigo-100/85">
            <p className="font-semibold text-amber-300 tracking-wide">24/7 Travel Support Desk</p>
            <div className="space-y-2">
              <p className="flex items-center gap-2 text-white font-medium font-num">
                <Phone className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>+91 1800-202-8747 (Toll-Free)</span>
              </p>
              <p className="flex items-center gap-2 text-white font-medium">
                <Mail className="w-3.5 h-3.5 text-orange-400 shrink-0" />
                <span>support@tripsphere.travel</span>
              </p>
              <p className="flex items-center gap-2 text-indigo-200/80 font-num">
                <Clock className="w-3.5 h-3.5 text-amber-300 shrink-0" />
                <span>Daily · 06:00 – 23:30 IST</span>
              </p>
            </div>
            <p className="text-[11px] text-indigo-200/75 leading-relaxed pt-1">
              Partner &amp; API onboarding:{' '}
              <span className="text-indigo-100 font-medium">partners@tripsphere.travel</span>
            </p>
            <div className="pt-1 flex items-center gap-3">
              <button
                type="button"
                onClick={() => handleNavigate('about')}
                className="hover:text-orange-300 transition-colors cursor-pointer font-medium"
              >
                About Us
              </button>
              <span className="text-indigo-400/50" aria-hidden="true">·</span>
              <button
                type="button"
                onClick={() => handleNavigate('contact')}
                className="hover:text-orange-300 transition-colors cursor-pointer font-medium"
              >
                Contact Desk
              </button>
            </div>
          </div>
        </div>

        {/* Accepted Payment Methods & Provider Adapter Info Row */}
        <div className="border-t border-indigo-400/15 bg-white/[0.03]">
          <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-4 flex flex-col md:flex-row items-start md:items-center justify-between gap-3 text-[11px] text-indigo-200/85">
            <div className="flex flex-wrap items-center gap-2">
              <CreditCard className="w-3.5 h-3.5 text-amber-300 shrink-0" />
              <span className="font-semibold text-white">Sandbox Payments:</span>
              <span>UPI</span>
              <span className="text-indigo-400/50">·</span>
              <span>Visa &amp; Mastercard</span>
              <span className="text-indigo-400/50">·</span>
              <span>RuPay</span>
              <span className="text-indigo-400/50">·</span>
              <span>NetBanking</span>
              <span className="text-indigo-400/50">·</span>
              <span>Instant Refund Tracking</span>
            </div>
            <div className="flex flex-wrap items-center gap-2 text-indigo-200/75">
              <span className="font-semibold text-indigo-100">Provider Layer:</span>
              <span>AbhiBus Adapter</span>
              <span className="text-indigo-400/50">·</span>
              <span>Rail Data Adapter</span>
              <span className="text-indigo-400/50">·</span>
              <span>Flight GDS Adapter</span>
            </div>
          </div>
        </div>

        {/* Bottom Copyright & Compliance Bar */}
        <div className="bg-[#090617]/90 border-t border-indigo-400/15">
          <div className="py-4 px-4 sm:px-6 lg:px-8 max-w-7xl mx-auto flex flex-col sm:flex-row items-center justify-between gap-2 text-[11px] text-indigo-200/70">
            <span>
              © {new Date().getFullYear()} TripSphere Travel Technologies Pvt. Ltd. · CIN: U63040TG2026PTC184290
            </span>
            <span>Demo schedules are clearly marked until authorized partner API keys are configured.</span>
          </div>
        </div>
      </footer>
    </div>
  );
}
