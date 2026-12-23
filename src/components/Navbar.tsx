import React, { useState } from 'react';
import { ArrowLeft, Menu, Moon, Sun, X } from 'lucide-react';
import type { AppView, User } from '../types';

export const TRIPSPHERE_LOGO_SRC = '/assets/aistudio/image_2f73dc07.png';

interface NavbarProps {
  currentView: AppView;
  user: User | null;
  darkMode: boolean;
  onNavigate: (view: AppView) => void;
  onToggleTheme: () => void;
  onLogout: () => void;
}

const VIEW_LABELS: Record<AppView, string> = {
  home: 'Home',
  bus: 'Bus Booking',
  train: 'Train Booking',
  flight: 'Flight Booking',
  'my-bookings': 'My Bookings & E-Tickets',
  dashboard: 'Traveler Dashboard',
  admin: 'Administrator Operations Console',
  login: 'Customer Sign In',
  register: 'Create Customer Account',
  'admin-login': 'Administrator Portal Login',
  profile: 'Account Profile',
  about: 'About TripSphere',
  contact: 'Travel Support Desk',
};

export function TripSphereLogo({
  className = 'h-11 w-auto',
  framed = true,
}: {
  className?: string;
  framed?: boolean;
}) {
  return (
    <span
      className={`inline-flex items-center justify-center shrink-0 overflow-hidden ${
        framed
          ? 'bg-white rounded-lg px-2 py-0.5 dark:ring-1 dark:ring-slate-700/70'
          : ''
      }`}
    >
      <img
        src={TRIPSPHERE_LOGO_SRC}
        alt="TripSphere — Search, Compare, Book, Travel"
        className={`${className} object-contain select-none`}
      />
    </span>
  );
}

export const Navbar: React.FC<NavbarProps> = ({
  currentView,
  user,
  darkMode,
  onNavigate,
  onToggleTheme,
  onLogout,
}) => {
  const [mobileOpen, setMobileOpen] = useState(false);
  const isHomePage = currentView === 'home';

  const primaryLinks: Array<{ label: string; view: AppView }> = [
    { label: 'Home', view: 'home' },
    { label: 'Buses', view: 'bus' },
    { label: 'Trains', view: 'train' },
    { label: 'Flights', view: 'flight' },
    { label: 'My Bookings', view: 'my-bookings' },
    { label: 'About', view: 'about' },
    { label: 'Contact', view: 'contact' },
  ];

  const handleLinkClick = (view: AppView) => {
    setMobileOpen(false);
    onNavigate(view);
  };

  // On inner pages (non-home), hide the full multi-link top navigation bar and show only a clean Back-to-Home return bar.
  if (!isHomePage) {
    return (
      <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#081226]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 min-w-0">
            <button
              type="button"
              onClick={() => handleLinkClick('home')}
              className="inline-flex items-center gap-2 px-3.5 py-2 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-xs font-semibold text-slate-800 dark:text-slate-100 hover:border-orange-500 hover:text-orange-600 dark:hover:text-orange-400 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back to Home
            </button>
            <span className="hidden sm:inline-block h-5 w-px bg-slate-200 dark:bg-slate-800" aria-hidden="true" />
            <button
              type="button"
              onClick={() => handleLinkClick('home')}
              aria-label="Return to TripSphere Home"
              className="hidden sm:inline-flex items-center shrink-0 cursor-pointer"
            >
              <TripSphereLogo className="h-9 w-auto" />
            </button>
            <span className="text-slate-300 dark:text-slate-700 hidden md:inline" aria-hidden="true">
              /
            </span>
            <span className="text-xs sm:text-sm font-semibold text-slate-700 dark:text-slate-200 truncate">
              {VIEW_LABELS[currentView]}
            </span>
          </div>

          <div className="flex items-center gap-2.5 shrink-0">
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
              className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
            >
              {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
            </button>
            {user && (
              <>
                <button
                  type="button"
                  onClick={() => handleLinkClick(user.role === 'admin' ? 'admin' : 'profile')}
                  className="hidden sm:inline-block text-xs font-semibold text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 max-w-[130px] truncate cursor-pointer"
                >
                  {user.full_name}
                </button>
                <button
                  type="button"
                  onClick={onLogout}
                  className="px-3 py-1.5 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                >
                  Sign Out
                </button>
              </>
            )}
          </div>
        </div>
      </header>
    );
  }

  // First page (Home): Display full top navigation bar with the new TripSphere logo
  return (
    <header className="sticky top-0 z-40 bg-white/95 dark:bg-[#081226]/95 backdrop-blur-md border-b border-slate-200 dark:border-slate-800">
      <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 h-18 flex items-center justify-between gap-6">
        {/* Zone 1: TripSphere Brand Logo */}
        <button
          type="button"
          onClick={() => handleLinkClick('home')}
          aria-label="TripSphere Home"
          className="inline-flex items-center shrink-0 cursor-pointer"
        >
          <TripSphereLogo className="h-11 sm:h-12 w-auto" />
        </button>

        {/* Zone 2: Clean single-line navigation links (Shown on Home Page Only) */}
        <nav aria-label="Primary Navigation" className="hidden lg:flex items-center gap-6 text-sm font-medium">
          {primaryLinks.map((item) => {
            const active = currentView === item.view;
            return (
              <button
                key={item.view}
                type="button"
                onClick={() => handleLinkClick(item.view)}
                className={`relative py-1 whitespace-nowrap shrink-0 transition-colors cursor-pointer ${
                  active
                    ? 'text-[#0A2558] dark:text-orange-400 font-semibold'
                    : 'text-slate-600 dark:text-slate-300 hover:text-[#0A2558] dark:hover:text-white'
                }`}
              >
                {item.label}
                {active && (
                  <span className="absolute left-0 right-0 -bottom-[24px] h-0.5 bg-gradient-to-r from-blue-700 to-orange-500" />
                )}
              </button>
            );
          })}
          {user ? (
            <button
              type="button"
              onClick={() => handleLinkClick(user.role === 'admin' ? 'admin' : 'dashboard')}
              className="relative py-1 whitespace-nowrap shrink-0 text-slate-600 dark:text-slate-300 hover:text-[#0A2558] dark:hover:text-white transition-colors cursor-pointer"
            >
              {user.role === 'admin' ? 'Admin Console' : 'User Dashboard'}
            </button>
          ) : (
            <button
              type="button"
              onClick={() => handleLinkClick('admin-login')}
              className="relative py-1 whitespace-nowrap shrink-0 text-slate-600 dark:text-slate-300 hover:text-orange-600 dark:hover:text-orange-400 transition-colors cursor-pointer"
            >
              Admin Portal
            </button>
          )}
        </nav>

        {/* Zone 3: Theme switch & Account Action */}
        <div className="flex items-center gap-3 shrink-0">
          <button
            type="button"
            onClick={onToggleTheme}
            aria-label={darkMode ? 'Switch to light mode' : 'Switch to dark mode'}
            className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
          >
            {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
          </button>

          {user ? (
            <div className="hidden sm:flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleLinkClick('profile')}
                className="text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-blue-700 dark:hover:text-blue-400 whitespace-nowrap shrink-0 max-w-[140px] truncate cursor-pointer"
              >
                {user.full_name}
              </button>
              <button
                type="button"
                onClick={onLogout}
                className="px-3.5 py-2 text-xs font-semibold rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Sign Out
              </button>
            </div>
          ) : (
            <div className="hidden sm:flex items-center gap-2.5">
              <button
                type="button"
                onClick={() => handleLinkClick('login')}
                className="px-3 py-2 text-sm font-medium text-slate-700 dark:text-slate-200 hover:text-[#0A2558] dark:hover:text-white transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Log In
              </button>
              <button
                type="button"
                onClick={() => handleLinkClick('register')}
                className="px-4 py-2 text-sm font-semibold text-white bg-gradient-to-r from-[#0A2558] to-blue-700 hover:from-blue-900 hover:to-blue-800 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-xs"
              >
                Register
              </button>
            </div>
          )}

          <button
            type="button"
            onClick={() => setMobileOpen((prev) => !prev)}
            aria-label="Toggle navigation menu"
            className="lg:hidden w-10 h-10 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200 cursor-pointer"
          >
            {mobileOpen ? <X className="w-5 h-5" /> : <Menu className="w-5 h-5" />}
          </button>
        </div>
      </div>

      {/* Responsive Mobile Navigation Drawer (Home Page Only) */}
      {mobileOpen && (
        <div className="lg:hidden border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-[#081226] px-4 py-4 space-y-2">
          <div className="grid grid-cols-2 gap-2">
            {primaryLinks.map((item) => (
              <button
                key={item.view}
                type="button"
                onClick={() => handleLinkClick(item.view)}
                className={`text-left px-3 py-2.5 rounded-lg text-sm font-medium transition-colors ${
                  currentView === item.view
                    ? 'bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400'
                    : 'text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800'
                }`}
              >
                {item.label}
              </button>
            ))}
            {user ? (
              <button
                type="button"
                onClick={() => handleLinkClick(user.role === 'admin' ? 'admin' : 'dashboard')}
                className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-blue-700 dark:text-blue-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                {user.role === 'admin' ? 'Admin Console' : 'User Dashboard'}
              </button>
            ) : (
              <button
                type="button"
                onClick={() => handleLinkClick('admin-login')}
                className="text-left px-3 py-2.5 rounded-lg text-sm font-medium text-orange-600 dark:text-orange-400 hover:bg-slate-100 dark:hover:bg-slate-800"
              >
                Admin Portal
              </button>
            )}
          </div>
          <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex items-center gap-2">
            {user ? (
              <>
                <button
                  type="button"
                  onClick={() => handleLinkClick('profile')}
                  className="flex-1 py-2.5 px-3 text-sm font-medium rounded-lg border border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  Profile ({user.full_name})
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setMobileOpen(false);
                    onLogout();
                  }}
                  className="py-2.5 px-4 text-sm font-semibold rounded-lg bg-slate-900 dark:bg-slate-100 text-white dark:text-slate-900"
                >
                  Sign Out
                </button>
              </>
            ) : (
              <>
                <button
                  type="button"
                  onClick={() => handleLinkClick('login')}
                  className="flex-1 py-2.5 px-4 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200"
                >
                  Log In
                </button>
                <button
                  type="button"
                  onClick={() => handleLinkClick('register')}
                  className="flex-1 py-2.5 px-4 text-sm font-semibold rounded-lg bg-[#0A2558] text-white"
                >
                  Register
                </button>
              </>
            )}
          </div>
        </div>
      )}
    </header>
  );
};
