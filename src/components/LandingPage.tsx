import React, { useState } from 'react';
import { motion } from 'motion/react';
import {
  ArrowLeftRight,
  ArrowRight,
  Bus,
  Calendar,
  FileDown,
  MapPin,
  Plane,
  Search,
  ShieldCheck,
  Ticket,
  TrainFront,
  Users,
} from 'lucide-react';
import type { AppView, LocationOption, PopularRoute, SearchPrefill, TransportMode } from '../types';
import { api } from '../api/client';

interface LandingPageProps {
  popularRoutes: PopularRoute[];
  locations: Record<TransportMode, LocationOption[]>;
  onSearchSubmit: (prefill: SearchPrefill) => void;
  onNavigate: (view: AppView) => void;
}

const HERO_IMAGE = '/src/assets/images/hero_travel_horizon_1796967739409.jpg';

const MODE_VISUALS: Record<
  TransportMode,
  {
    image: string;
    alt: string;
    label: string;
    fleetTitle: string;
    corridorNote: string;
    demoKey: string;
  }
> = {
  bus: {
    image: '/src/assets/images/mode_coach_bus_1796970138138.jpg',
    alt: 'Modern white and blue multi-axle intercity coach bus traveling along an elevated expressway at golden hour',
    label: 'Intercity Coach & Sleeper Bus',
    fleetTitle: 'Volvo Multi-Axle & AC Sleeper Fleet',
    corridorNote: 'Live 2-deck seat maps · Lower 2+2 & Upper 1+2 berths · Instant locking',
    demoKey: 'DEMO_ABHIBUS_SANDBOX_KEY',
  },
  train: {
    image: '/src/assets/images/mode_express_train_1796970139548.jpg',
    alt: 'Aerodynamic high-speed passenger express train crossing a sunlit viaduct bridge through green valleys',
    label: 'Express & Superfast Rail',
    fleetTitle: 'Vande Bharat & Tejas Rajdhani Corridors',
    corridorNote: 'Class availability across 1A, 2A, 3A & Executive Chair Car',
    demoKey: 'DEMO_RAIL_SANDBOX_KEY',
  },
  flight: {
    image: '/src/assets/images/mode_passenger_flight_1796970142269.jpg',
    alt: 'Commercial passenger jet airliner ascending above sunlit golden-hour clouds into a deep blue sky',
    label: 'Domestic Aviation',
    fleetTitle: 'Airbus A321neo & A350 Direct Flights',
    corridorNote: 'One-way & round-trip fare comparison · Cabin & check-in baggage details',
    demoKey: 'DEMO_FLIGHT_GDS_SANDBOX_KEY',
  },
};

const USAGE_STEPS = [
  {
    step: '01',
    title: 'Choose Bus, Train, or Flight',
    detail:
      'Pick a travel mode from the top navigation or search bar, enter your origin, destination, date, and traveler count, and jump straight into the dedicated booking workspace.',
    tip: 'Use the "Back to Home" button on any booking or account page whenever you want to return to the main navigation menu.',
    actionLabel: 'Open Bus Booking',
    actionView: 'bus' as AppView,
    Icon: Search,
  },
  {
    step: '02',
    title: 'Compare Table & Select Exact Seats',
    detail:
      'Toggle between the Schedule Comparison Table and Schedule Cards, sort by lowest fare or fastest trip, and pick Lower or Upper deck bus seats—or choose Train/Flight classes.',
    tip: 'Selected bus seats lock atomically in the SQL database so no two travelers can double-book the same berth.',
    actionLabel: 'Explore Train Schedules',
    actionView: 'train' as AppView,
    Icon: Ticket,
  },
  {
    step: '03',
    title: 'Sign In & Verify Demo Payment',
    detail:
      'Log in with your email or Google Sign-In (separate from the Administrator Portal), review your itemized fare box, and confirm payment using the built-in Demo API Sandbox.',
    tip: 'You can test both verified checkout and simulated failed payments (which release held seats immediately).',
    actionLabel: 'Customer Login / Google',
    actionView: 'login' as AppView,
    Icon: ShieldCheck,
  },
  {
    step: '04',
    title: 'Download PDF Ticket or Manage',
    detail:
      'Once verified, download your server-generated Python PDF e-ticket right away or manage bookings, refunds, and cancellations anytime inside My Bookings.',
    tip: 'Administrators can open the separate Admin Portal to monitor live KPIs, schedules, users, and audit trails.',
    actionLabel: 'Open My Bookings',
    actionView: 'my-bookings' as AppView,
    Icon: FileDown,
  },
];

const CAPABILITIES = [
  {
    index: '01.',
    title: 'Transactional Seat Integrity',
    description:
      'Every bus seat selection locks atomically inside a Python SQL transaction so two travelers never double-book the same berth.',
  },
  {
    index: '02.',
    title: 'Honest Live vs. Demo Provider Separation',
    description:
      'Independent Bus, Rail, and Flight adapters run clearly labeled sample schedules locally and switch to authorized partner APIs via environment variables.',
  },
  {
    index: '03.',
    title: 'Verified Sandbox Payment Pipeline',
    description:
      'Checkout sessions require HMAC-signed gateway verification before ticket issuance—never storing UPI PINs, OTPs, or raw card numbers.',
  },
  {
    index: '04.',
    title: 'Instant Python PDF E-Tickets & Refunds',
    description:
      'Download formatted PDF boarding passes generated server-side in Python, or cancel journeys with automatic seat release and refund tracking.',
  },
];

export const LandingPage: React.FC<LandingPageProps> = ({
  popularRoutes,
  locations,
  onSearchSubmit,
  onNavigate,
}) => {
  const today = new Date().toISOString().split('T')[0];
  const [mode, setMode] = useState<TransportMode>('bus');
  const [origin, setOrigin] = useState('Hyderabad');
  const [destination, setDestination] = useState('Bengaluru');
  const [journeyDate, setJourneyDate] = useState(today);
  const [returnDate, setReturnDate] = useState('');
  const [passengers, setPassengers] = useState(1);
  const [travelClass, setTravelClass] = useState('');
  const [formError, setFormError] = useState('');
  const [failedImages, setFailedImages] = useState<Record<string, boolean>>({});

  // Contact form state
  const [contactName, setContactName] = useState('');
  const [contactEmail, setContactEmail] = useState('');
  const [contactSubject, setContactSubject] = useState('Booking & Itinerary Assistance');
  const [contactMessage, setContactMessage] = useState('');
  const [contactStatus, setContactStatus] = useState<{ type: 'ok' | 'err'; text: string } | null>(null);
  const [sendingContact, setSendingContact] = useState(false);

  const handleModeSwitch = (nextMode: TransportMode) => {
    setMode(nextMode);
    setFormError('');
    if (nextMode === 'bus') {
      setOrigin('Hyderabad');
      setDestination('Bengaluru');
      setTravelClass('');
    } else if (nextMode === 'train') {
      setOrigin('New Delhi');
      setDestination('Mumbai');
      setTravelClass('3A');
    } else {
      setOrigin('New Delhi');
      setDestination('Mumbai');
      setTravelClass('Economy');
    }
  };

  const handleSwap = () => {
    const prevOrigin = origin;
    setOrigin(destination);
    setDestination(prevOrigin);
  };

  const handleSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (!origin.trim() || !destination.trim()) {
      setFormError('Please specify both an origin and destination.');
      return;
    }
    if (origin.trim().toLowerCase() === destination.trim().toLowerCase()) {
      setFormError('Origin and destination must be different.');
      return;
    }
    if (!journeyDate) {
      setFormError('Please select a journey date.');
      return;
    }
    setFormError('');
    onSearchSubmit({
      mode,
      origin: origin.trim(),
      destination: destination.trim(),
      date: journeyDate,
      returnDate: mode === 'flight' && returnDate ? returnDate : undefined,
      passengers,
      travelClass: travelClass || undefined,
    });
  };

  const handleContactSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setContactStatus(null);
    setSendingContact(true);
    try {
      const res = await api.sendContactMessage({
        name: contactName,
        email: contactEmail,
        subject: contactSubject,
        message: contactMessage,
      });
      setContactStatus({ type: 'ok', text: res.message });
      setContactName('');
      setContactEmail('');
      setContactMessage('');
    } catch (err) {
      setContactStatus({
        type: 'err',
        text: err instanceof Error ? err.message : 'Unable to send message.',
      });
    } finally {
      setSendingContact(false);
    }
  };

  const modeLocations = locations[mode] || [];

  return (
    <div className="bg-slate-50 dark:bg-[#0B1120]">
      {/* Hero Section with Full-Bleed Architectural Visual & Search Console */}
      <section className="relative overflow-hidden bg-slate-950">
        {!failedImages.hero ? (
          <img
            src={HERO_IMAGE}
            alt="Modern multimodal railway, road coach, and aviation transit hub at golden hour"
            referrerPolicy="no-referrer"
            onError={() => setFailedImages((p) => ({ ...p, hero: true }))}
            className="absolute inset-0 w-full h-full object-cover object-center opacity-70"
          />
        ) : (
          <div className="absolute inset-0 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950" />
        )}
        <div className="absolute inset-0 bg-gradient-to-b from-[#061433]/85 via-[#081C44]/65 to-[#06132E]/95" />

        <div className="relative max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-10 pb-16 lg:pt-14 lg:pb-20">
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-stretch">
            <div className="lg:col-span-6 flex flex-col justify-center">
              <p className="text-sm font-semibold text-orange-400 tracking-wide">
                Search · Compare · Book · Travel
              </p>
              <h1 className="mt-3 text-white font-display font-bold tracking-tight balance-headline text-4xl sm:text-5xl leading-[1.08]">
                One itinerary platform for road, rail, and air travel.
              </h1>
              <p className="mt-4 text-blue-100/90 text-base leading-relaxed max-w-xl">
                Search live-queried Bus, Train, and Flight corridors from a single booking desk—pick exact lower or upper
                deck coach seats, compare multi-class fares, complete sandbox checkout, and download PDF e-tickets.
              </p>
              <div className="mt-6 flex flex-wrap items-center gap-3">
                <button
                  type="button"
                  onClick={() => onNavigate('login')}
                  className="px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer shadow-sm"
                >
                  Customer Login &amp; Google Sign-In
                </button>
                <button
                  type="button"
                  onClick={() => onNavigate('admin-login')}
                  className="px-4 py-2.5 rounded-lg border border-white/30 bg-white/10 text-white hover:bg-white/20 text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                >
                  Administrator Portal
                </button>
              </div>
            </div>

            {/* Mode-Synchronized Editorial Travel Photography Showcase */}
            <div className="lg:col-span-6">
              <div className="relative h-[260px] sm:h-[310px] lg:h-full min-h-[290px] w-full rounded-xl overflow-hidden border border-white/15 bg-slate-900 shadow-2xl shadow-slate-950/40">
                {(['bus', 'train', 'flight'] as const).map((m) => {
                  const vis = MODE_VISUALS[m];
                  const isActive = mode === m;
                  return (
                    <div
                      key={m}
                      className={`absolute inset-0 transition-opacity duration-200 ${
                        isActive ? 'opacity-100 z-10' : 'opacity-0 z-0 pointer-events-none'
                      }`}
                    >
                      {!failedImages[`mode_${m}`] ? (
                        <img
                          src={vis.image}
                          alt={vis.alt}
                          referrerPolicy="no-referrer"
                          onError={() => setFailedImages((p) => ({ ...p, [`mode_${m}`]: true }))}
                          className="w-full h-full object-cover object-center"
                        />
                      ) : (
                        <div className="w-full h-full bg-gradient-to-br from-slate-800 via-blue-950 to-slate-950 flex items-center justify-center text-white font-display font-semibold">
                          {vis.fleetTitle}
                        </div>
                      )}
                      <div className="absolute inset-0 bg-gradient-to-t from-slate-950/90 via-slate-950/25 to-transparent" />
                      <div className="absolute inset-x-0 bottom-0 p-5 flex flex-col gap-1">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-blue-200">
                          <span className="font-semibold">{vis.label}</span>
                          <span className="font-mono text-[11px] text-slate-300">{vis.demoKey}</span>
                        </div>
                        <h2 className="text-lg sm:text-xl font-display font-bold text-white tracking-tight">
                          {vis.fleetTitle}
                        </h2>
                        <p className="text-xs text-slate-200/90 leading-relaxed">{vis.corridorNote}</p>
                      </div>
                    </div>
                  );
                })}
              </div>
            </div>
          </div>

          {/* Interactive Travel Search Console */}
          <div className="mt-10 bg-white dark:bg-slate-900 rounded-xl border border-slate-200/90 dark:border-slate-800 shadow-2xl shadow-slate-950/30 p-5 sm:p-6">
            <div className="flex flex-wrap items-center justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
              <div
                role="tablist"
                aria-label="Select Transport Mode"
                className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg"
              >
                {(
                  [
                    { id: 'bus', label: 'Bus', Icon: Bus },
                    { id: 'train', label: 'Train', Icon: TrainFront },
                    { id: 'flight', label: 'Flights', Icon: Plane },
                  ] as const
                ).map(({ id, label, Icon }) => (
                  <button
                    key={id}
                    type="button"
                    role="tab"
                    aria-selected={mode === id}
                    onClick={() => handleModeSwitch(id)}
                    className={`inline-flex items-center gap-2 px-4 py-2 text-sm font-semibold rounded-md transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                      mode === id
                        ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                        : 'text-slate-600 dark:text-slate-300 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    <Icon className="w-4 h-4" />
                    {label}
                  </button>
                ))}
              </div>
              <p className="text-xs text-slate-500 dark:text-slate-400">
                Sample schedules run in clearly labeled DEMO provider mode until live API keys are added.
              </p>
            </div>

            <form onSubmit={handleSubmit} className="mt-5">
              <div className="grid grid-cols-1 md:grid-cols-12 gap-3.5 items-end">
                {/* Origin */}
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    {mode === 'train' ? 'Source Station' : mode === 'flight' ? 'From Airport' : 'Source City'}
                  </label>
                  <input
                    list={`origins-${mode}`}
                    value={origin}
                    onChange={(e) => setOrigin(e.target.value)}
                    placeholder="Enter city or code"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-blue-600 focus:outline-none"
                  />
                  <datalist id={`origins-${mode}`}>
                    {modeLocations.map((loc) => (
                      <option key={loc.code} value={loc.name}>
                        {loc.code}
                      </option>
                    ))}
                  </datalist>
                </div>

                {/* Swap */}
                <div className="hidden md:flex md:col-span-1 justify-center pb-1">
                  <button
                    type="button"
                    onClick={handleSwap}
                    aria-label="Swap origin and destination"
                    className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 transition-colors cursor-pointer"
                  >
                    <ArrowLeftRight className="w-4 h-4" />
                  </button>
                </div>

                {/* Destination */}
                <div className="md:col-span-3">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    {mode === 'train' ? 'Destination Station' : mode === 'flight' ? 'To Airport' : 'Destination City'}
                  </label>
                  <input
                    list={`destinations-${mode}`}
                    value={destination}
                    onChange={(e) => setDestination(e.target.value)}
                    placeholder="Enter destination"
                    className="w-full h-11 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm focus:border-blue-600 focus:outline-none"
                  />
                  <datalist id={`destinations-${mode}`}>
                    {modeLocations.map((loc) => (
                      <option key={loc.code} value={loc.name}>
                        {loc.code}
                      </option>
                    ))}
                  </datalist>
                </div>

                {/* Date */}
                <div className={mode === 'flight' ? 'md:col-span-2' : 'md:col-span-2'}>
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    <span className="inline-flex items-center gap-1">
                      <Calendar className="w-3.5 h-3.5" />
                      Departure
                    </span>
                  </label>
                  <input
                    type="date"
                    min={today}
                    value={journeyDate}
                    onChange={(e) => setJourneyDate(e.target.value)}
                    className="w-full h-11 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono tabular-num focus:border-blue-600 focus:outline-none"
                  />
                </div>

                {/* Travelers */}
                <div className="md:col-span-1">
                  <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                    <span className="inline-flex items-center gap-1">
                      <Users className="w-3.5 h-3.5" />
                      Pax
                    </span>
                  </label>
                  <select
                    value={passengers}
                    onChange={(e) => setPassengers(Number(e.target.value))}
                    className="w-full h-11 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-sm font-mono tabular-num"
                  >
                    {[1, 2, 3, 4, 5, 6].map((n) => (
                      <option key={n} value={n}>
                        {n}
                      </option>
                    ))}
                  </select>
                </div>

                {/* Search Button */}
                <div className="md:col-span-2">
                  <button
                    type="submit"
                    className="w-full h-11 px-5 inline-flex items-center justify-center gap-2 rounded-lg bg-gradient-to-r from-[#0A2558] to-blue-700 hover:from-blue-900 hover:to-blue-800 text-white text-sm font-semibold transition-all whitespace-nowrap shrink-0 cursor-pointer shadow-sm"
                  >
                    <Search className="w-4 h-4" />
                    Search {mode === 'bus' ? 'Buses' : mode === 'train' ? 'Trains' : 'Flights'}
                  </button>
                </div>
              </div>

              {mode === 'flight' && (
                <div className="mt-3.5 pt-3.5 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4">
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400">
                      Return Date (Optional)
                    </label>
                    <input
                      type="date"
                      min={journeyDate}
                      value={returnDate}
                      onChange={(e) => setReturnDate(e.target.value)}
                      className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs font-mono tabular-num"
                    />
                  </div>
                  <div className="flex items-center gap-2">
                    <label className="text-xs font-medium text-slate-600 dark:text-slate-400">Cabin Class</label>
                    <select
                      value={travelClass}
                      onChange={(e) => setTravelClass(e.target.value)}
                      className="h-9 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-slate-100 text-xs"
                    >
                      <option value="">All Cabins</option>
                      <option value="Economy">Economy</option>
                      <option value="Premium Economy">Premium Economy</option>
                      <option value="Business">Business</option>
                    </select>
                  </div>
                </div>
              )}

              {formError && (
                <p role="alert" className="mt-3 text-sm font-medium text-red-700 dark:text-red-400">
                  {formError}
                </p>
              )}
            </form>
          </div>

          {/* Grounded Platform Metrics Strip */}
          <div className="mt-8 grid grid-cols-2 lg:grid-cols-4 gap-6 pt-6 border-t border-white/15 text-white">
            <div>
              <p className="text-2xl font-display font-bold font-mono tabular-num">3 Modes</p>
              <p className="text-xs text-slate-300 mt-0.5">Intercity Bus, Rail &amp; Domestic Flights</p>
            </div>
            <div>
              <p className="text-2xl font-display font-bold font-mono tabular-num">20 Tables</p>
              <p className="text-xs text-slate-300 mt-0.5">Normalized SQL Schema with Atomic Locking</p>
            </div>
            <div>
              <p className="text-2xl font-display font-bold font-mono tabular-num">6 Adapters</p>
              <p className="text-xs text-slate-300 mt-0.5">Independent Python Partner API Services</p>
            </div>
            <div>
              <p className="text-2xl font-display font-bold font-mono tabular-num">PDF Ready</p>
              <p className="text-xs text-slate-300 mt-0.5">Server-Generated Boarding Passes</p>
            </div>
          </div>
        </div>
      </section>

      {/* Clear Step-by-Step Usage Guide */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 pt-16 lg:pt-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">Clear Platform Usage Guide</p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
              How to search, select seats, and book in 4 steps
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
            Every section opens as a focused, distraction-free workspace. Click{' '}
            <span className="font-semibold text-slate-900 dark:text-white">Back to Home</span> anytime to return here.
          </p>
        </div>

        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-5">
          {USAGE_STEPS.map((item, idx) => {
            const StepIcon = item.Icon;
            return (
              <motion.div
                key={item.step}
                initial={{ opacity: 0, y: 14 }}
                whileInView={{ opacity: 1, y: 0 }}
                viewport={{ once: true, amount: 0.25 }}
                transition={{ duration: 0.28, delay: idx * 0.05, ease: [0.16, 1, 0.3, 1] }}
                whileHover={{ y: -3 }}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 flex flex-col justify-between transition-colors hover:border-blue-500/70"
              >
                <div>
                  <div className="flex items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                    <span className="font-num text-2xl font-extrabold text-blue-700 dark:text-blue-400">
                      {item.step}
                    </span>
                    <span className="w-9 h-9 rounded-lg bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400 inline-flex items-center justify-center">
                      <StepIcon className="w-4 h-4" />
                    </span>
                  </div>
                  <h3 className="mt-4 text-base font-display font-bold text-slate-900 dark:text-white">
                    {item.title}
                  </h3>
                  <p className="mt-2 text-xs sm:text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {item.detail}
                  </p>
                  <p className="mt-3 text-xs text-slate-500 dark:text-slate-400 leading-relaxed bg-slate-50 dark:bg-slate-950/70 rounded-lg p-2.5 border border-slate-100 dark:border-slate-800/80">
                    {item.tip}
                  </p>
                </div>

                <button
                  type="button"
                  onClick={() => onNavigate(item.actionView)}
                  className="mt-4 pt-3 border-t border-slate-100 dark:border-slate-800 inline-flex items-center justify-between w-full text-xs font-semibold text-blue-700 dark:text-blue-400 hover:text-blue-800 dark:hover:text-blue-300 cursor-pointer"
                >
                  <span>{item.actionLabel}</span>
                  <ArrowRight className="w-3.5 h-3.5" />
                </button>
              </motion.div>
            );
          })}
        </div>
      </section>

      {/* Signature Destinations Bento Showcase */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-10">
          <div>
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">Curated Corridors</p>
            <h2 className="mt-1 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
              Signature destinations ready to board
            </h2>
          </div>
          <p className="text-sm text-slate-600 dark:text-slate-400 max-w-md">
            Hand-picked intercity corridors combining coach, rail, and flight options with verified schedules and seat
            maps.
          </p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
          {/* Left Featured Tall Card: Goa */}
          <article className="lg:col-span-6 relative min-h-[440px] lg:min-h-[530px] rounded-2xl overflow-hidden group shadow-md border border-slate-200/80 dark:border-slate-800 bg-slate-900">
            {!failedImages.Goa ? (
              <img
                src="/src/assets/images/dest_coastal_goa_1796967741058.jpg"
                alt="Goa coastal shoreline and tropical headland at golden hour"
                referrerPolicy="no-referrer"
                onError={() => setFailedImages((p) => ({ ...p, Goa: true }))}
                className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
              />
            ) : (
              <div className="absolute inset-0 bg-gradient-to-br from-slate-800 via-blue-950 to-slate-950" />
            )}
            <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/35 to-transparent" />

            <div className="relative h-full flex flex-col justify-end p-6 sm:p-8">
              <div className="inline-flex items-center gap-1.5 text-xs font-semibold text-amber-300">
                <MapPin className="w-3.5 h-3.5 shrink-0" />
                <span>Coastal Arabian Sea · 10h 15m Coach</span>
              </div>

              <div className="mt-2 flex items-baseline justify-between gap-4">
                <h3 className="text-3xl sm:text-4xl font-display font-bold text-white tracking-tight">Goa</h3>
                <span className="font-num text-2xl sm:text-3xl font-bold text-amber-400">₹1,450</span>
              </div>

              <p className="mt-2.5 text-sm text-slate-200/95 leading-relaxed max-w-lg">
                Overnight Volvo AC sleepers departing Bengaluru every evening, Konkan Vande Bharat rail corridors, and
                direct 80–minute flights.
              </p>

              <div className="mt-5">
                <button
                  type="button"
                  onClick={() =>
                    onSearchSubmit({
                      mode: 'bus',
                      origin: 'Bengaluru',
                      destination: 'Goa',
                      date: today,
                      passengers: 1,
                    })
                  }
                  className="inline-flex items-center gap-2 px-5 py-3 rounded-xl bg-orange-500 hover:bg-orange-600 text-white text-sm font-semibold shadow-lg shadow-orange-950/30 transition-colors cursor-pointer"
                >
                  <span>Explore Bengaluru → Goa Coaches</span>
                  <ArrowRight className="w-4 h-4" />
                </button>
              </div>
            </div>
          </article>

          {/* Right Column: Mumbai Split Card + Manali & Jaipur Cards */}
          <div className="lg:col-span-6 flex flex-col gap-6">
            {/* Top Horizontal Split Card: Mumbai */}
            <article className="group bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm hover:shadow-md transition-shadow grid grid-cols-1 sm:grid-cols-12">
              <div className="sm:col-span-5 relative min-h-[210px] sm:min-h-[255px] bg-slate-200 dark:bg-slate-800 overflow-hidden">
                {!failedImages.Mumbai ? (
                  <img
                    src="/src/assets/images/dest_mumbai_skyline_1796967741802.jpg"
                    alt="Mumbai illuminated Bandra-Worli Sea Link and coastline skyline at twilight"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((p) => ({ ...p, Mumbai: true }))}
                    className="w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="w-full h-full flex items-center justify-center bg-gradient-to-br from-slate-800 to-blue-950 text-white font-display font-semibold">
                    Mumbai
                  </div>
                )}
              </div>

              <div className="sm:col-span-7 p-5 sm:p-6 flex flex-col justify-between">
                <div>
                  <div className="flex items-center justify-between gap-2 text-xs">
                    <span className="font-semibold text-orange-600 dark:text-orange-400">Financial Coastline</span>
                    <span className="font-mono font-semibold text-slate-400 dark:text-slate-500">BOM</span>
                  </div>
                  <h3 className="mt-1.5 text-2xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
                    Mumbai
                  </h3>
                  <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    Tejas Rajdhani overnight rail and high-frequency Delhi–Mumbai A350 &amp; A321neo non-stop departures
                    with transparent baggage tiers.
                  </p>
                </div>

                <div className="mt-5 pt-4 border-t border-slate-100 dark:border-slate-800 flex items-end justify-between gap-3">
                  <div>
                    <p className="text-[11px] font-medium text-slate-500 dark:text-slate-400">2h 10m Direct</p>
                    <p className="font-num text-lg font-bold text-slate-900 dark:text-white">From ₹5,490</p>
                  </div>
                  <button
                    type="button"
                    onClick={() =>
                      onSearchSubmit({
                        mode: 'flight',
                        origin: 'New Delhi',
                        destination: 'Mumbai',
                        date: today,
                        passengers: 1,
                      })
                    }
                    className="inline-flex items-center gap-1.5 px-4 py-2.5 rounded-xl bg-[#0A2558] hover:bg-blue-900 text-white text-xs font-semibold transition-colors whitespace-nowrap cursor-pointer"
                  >
                    <span>Book Flight</span>
                    <ArrowRight className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
            </article>

            {/* Bottom 2-Card Grid: Manali & Jaipur */}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-6 flex-1">
              {/* Manali */}
              <article
                onClick={() =>
                  onSearchSubmit({
                    mode: 'bus',
                    origin: 'New Delhi',
                    destination: 'Manali',
                    date: today,
                    passengers: 1,
                  })
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSearchSubmit({
                      mode: 'bus',
                      origin: 'New Delhi',
                      destination: 'Manali',
                      date: today,
                      passengers: 1,
                    });
                  }
                }}
                className="relative min-h-[240px] rounded-2xl overflow-hidden group cursor-pointer shadow-sm border border-slate-200/80 dark:border-slate-800 bg-slate-900"
              >
                {!failedImages.Manali ? (
                  <img
                    src="/src/assets/images/dest_mountain_manali_1796967739816.jpg"
                    alt="Manali Himalayan mountain valley road surrounded by snow peaks and pine forests"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((p) => ({ ...p, Manali: true }))}
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-blue-950" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/35 to-transparent" />
                <div className="relative h-full flex flex-col justify-end p-5">
                  <p className="text-[11px] font-semibold text-amber-300">Himachal Himalayas · 11h 30m Overnight</p>
                  <h3 className="mt-0.5 text-xl font-display font-bold text-white">Manali</h3>
                  <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between gap-2">
                    <span className="font-num text-sm font-bold text-white">From ₹1,590</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-400 group-hover:text-orange-300">
                      Explore
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </article>

              {/* Jaipur */}
              <article
                onClick={() =>
                  onSearchSubmit({
                    mode: 'train',
                    origin: 'New Delhi',
                    destination: 'Jaipur',
                    date: today,
                    passengers: 1,
                  })
                }
                role="button"
                tabIndex={0}
                onKeyDown={(e) => {
                  if (e.key === 'Enter' || e.key === ' ') {
                    e.preventDefault();
                    onSearchSubmit({
                      mode: 'train',
                      origin: 'New Delhi',
                      destination: 'Jaipur',
                      date: today,
                      passengers: 1,
                    });
                  }
                }}
                className="relative min-h-[240px] rounded-2xl overflow-hidden group cursor-pointer shadow-sm border border-slate-200/80 dark:border-slate-800 bg-slate-900"
              >
                {!failedImages.Jaipur ? (
                  <img
                    src="/src/assets/images/dest_jaipur_palace_1796967740326.jpg"
                    alt="Jaipur sandstone heritage palace arches and warm Rajasthan courtyard architecture"
                    referrerPolicy="no-referrer"
                    onError={() => setFailedImages((p) => ({ ...p, Jaipur: true }))}
                    className="absolute inset-0 w-full h-full object-cover object-center transition-transform duration-500 group-hover:scale-105"
                  />
                ) : (
                  <div className="absolute inset-0 bg-gradient-to-br from-slate-800 to-amber-950" />
                )}
                <div className="absolute inset-0 bg-gradient-to-t from-slate-950/95 via-slate-950/35 to-transparent" />
                <div className="relative h-full flex flex-col justify-end p-5">
                  <p className="text-[11px] font-semibold text-amber-300">Rajasthan Heritage · 4h 15m Express</p>
                  <h3 className="mt-0.5 text-xl font-display font-bold text-white">Jaipur</h3>
                  <div className="mt-3 pt-3 border-t border-white/15 flex items-center justify-between gap-2">
                    <span className="font-num text-sm font-bold text-white">From ₹945</span>
                    <span className="inline-flex items-center gap-1 text-xs font-semibold text-orange-400 group-hover:text-orange-300">
                      Explore
                      <ArrowRight className="w-3.5 h-3.5" />
                    </span>
                  </div>
                </div>
              </article>
            </div>
          </div>
        </div>
      </section>

      {/* Popular Routes Table-Style Grid (Backed by Python Database) */}
      <section className="border-y border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/50">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16">
          <div className="flex flex-col sm:flex-row sm:items-end justify-between gap-4 mb-8">
            <div>
              <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">Direct Database Catalog</p>
              <h2 className="mt-1 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
                Popular Bus, Train &amp; Flight routes
              </h2>
            </div>
            <div className="flex items-center gap-3">
              <button
                type="button"
                onClick={() => onNavigate('bus')}
                className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                All Buses
              </button>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <button
                type="button"
                onClick={() => onNavigate('train')}
                className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                All Trains
              </button>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <button
                type="button"
                onClick={() => onNavigate('flight')}
                className="text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-700 dark:hover:text-blue-400 cursor-pointer"
              >
                All Flights
              </button>
            </div>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
            {popularRoutes.slice(0, 9).map((route) => (
              <button
                key={route.id}
                type="button"
                onClick={() =>
                  onSearchSubmit({
                    mode: route.mode,
                    origin: route.origin_name,
                    destination: route.destination_name,
                    date: today,
                    passengers: 1,
                  })
                }
                className="text-left p-5 rounded-xl bg-slate-50 dark:bg-slate-900 border border-slate-200 dark:border-slate-800 hover:border-blue-600 dark:hover:border-blue-500 transition-colors flex flex-col justify-between gap-4 cursor-pointer"
              >
                <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                  <span className="font-semibold uppercase tracking-wide text-blue-700 dark:text-blue-400">
                    {route.mode}
                  </span>
                  <span className="font-mono tabular-num">
                    {route.distance_km} km · {route.duration_label}
                  </span>
                </div>
                <div className="flex items-center justify-between gap-3">
                  <div>
                    <p className="font-display font-bold text-base text-slate-900 dark:text-white">
                      {route.origin_name} → {route.destination_name}
                    </p>
                    <p className="text-xs font-mono text-slate-500 dark:text-slate-400 mt-0.5">
                      {route.origin_code} to {route.destination_code}
                    </p>
                  </div>
                  <div className="text-right shrink-0">
                    <p className="text-xs text-slate-500 dark:text-slate-400">From</p>
                    <p className="text-base font-bold font-mono tabular-num text-slate-900 dark:text-white">
                      ₹{route.min_fare.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>

      {/* Platform Architecture & Editorial Capabilities */}
      <section className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 lg:py-20">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-12 items-start">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">Engineering Architecture</p>
            <h2 className="mt-2 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white tracking-tight balance-headline">
              Built like production travel infrastructure, transparent by design.
            </h2>
            <p className="mt-4 text-sm sm:text-base text-slate-600 dark:text-slate-400 leading-relaxed">
              TripSphere separates provider integrations, transactional SQL inventory locking, payment verification, and
              role-based access inside a clean Python backend—so customers and administrators always see verified state.
            </p>
            <div className="mt-6 flex flex-wrap gap-3">
              <button
                type="button"
                onClick={() => onNavigate('register')}
                className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
              >
                Create Traveler Account
              </button>
              <button
                type="button"
                onClick={() => onNavigate('admin-login')}
                className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 text-sm font-semibold transition-colors cursor-pointer"
              >
                Open Admin Portal
              </button>
            </div>
          </div>

          <div className="lg:col-span-7 divide-y divide-slate-200 dark:divide-slate-800 border-t border-b border-slate-200 dark:border-slate-800">
            {CAPABILITIES.map((cap) => (
              <div key={cap.index} className="py-6 grid grid-cols-1 sm:grid-cols-12 gap-3">
                <div className="sm:col-span-2 font-mono text-sm font-semibold text-blue-700 dark:text-blue-400">
                  {cap.index}
                </div>
                <div className="sm:col-span-10">
                  <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                    {cap.title}
                  </h3>
                  <p className="mt-1.5 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
                    {cap.description}
                  </p>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Contact & Travel Desk Section */}
      <section className="border-t border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/60">
        <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-16 grid grid-cols-1 lg:grid-cols-12 gap-10">
          <div className="lg:col-span-5">
            <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">24/7 Travel Support Desk</p>
            <h2 className="mt-1 text-2xl font-display font-bold text-slate-900 dark:text-white">
              Need assistance with a booking or partner API setup?
            </h2>
            <p className="mt-3 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">
              Every inquiry submitted here is validated and logged directly by the Python backend into the TripSphere
              support audit trail.
            </p>
            <dl className="mt-6 space-y-3 text-sm">
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Support Desk Email</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">support@tripsphere.travel</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Helpline Hours</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">Daily · 06:00 – 23:30 IST</dd>
              </div>
              <div>
                <dt className="text-xs text-slate-500 dark:text-slate-400">Operations Hub</dt>
                <dd className="font-medium text-slate-900 dark:text-slate-100">Hyderabad &amp; Bengaluru, India</dd>
              </div>
            </dl>
          </div>

          <form
            onSubmit={handleContactSubmit}
            className="lg:col-span-7 bg-slate-50 dark:bg-slate-900 p-6 rounded-xl border border-slate-200 dark:border-slate-800 space-y-4"
          >
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Full Name
                </label>
                <input
                  required
                  value={contactName}
                  onChange={(e) => setContactName(e.target.value)}
                  placeholder="Rishik Sirikonda"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>
              <div>
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Email Address
                </label>
                <input
                  type="email"
                  required
                  value={contactEmail}
                  onChange={(e) => setContactEmail(e.target.value)}
                  placeholder="you@example.com"
                  className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                />
              </div>
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Subject</label>
              <input
                value={contactSubject}
                onChange={(e) => setContactSubject(e.target.value)}
                className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Message</label>
              <textarea
                required
                rows={3}
                value={contactMessage}
                onChange={(e) => setContactMessage(e.target.value)}
                placeholder="Tell us about your journey, refund status, or provider integration question..."
                className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
            {contactStatus && (
              <p
                className={`text-sm font-medium ${
                  contactStatus.type === 'ok'
                    ? 'text-emerald-700 dark:text-emerald-400'
                    : 'text-red-700 dark:text-red-400'
                }`}
              >
                {contactStatus.text}
              </p>
            )}
            <button
              type="submit"
              disabled={sendingContact}
              className="px-5 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-60 text-white text-sm font-semibold transition-colors cursor-pointer"
            >
              {sendingContact ? 'Sending...' : 'Send Support Inquiry'}
            </button>
          </form>
        </div>
      </section>
    </div>
  );
};
