import React, { useEffect, useState } from 'react';
import { AnimatePresence, motion } from 'motion/react';
import {
  AlertCircle,
  ArrowLeft,
  ArrowLeftRight,
  Bookmark,
  Bus,
  Check,
  CheckCircle2,
  Clock,
  Download,
  LayoutGrid,
  Lock,
  Plane,
  Search,
  ShieldCheck,
  Table2,
  TrainFront,
  XCircle,
} from 'lucide-react';
import { api } from '../api/client';
import type {
  AppView,
  BookingDetail,
  BusSeat,
  LocationOption,
  PassengerRecord,
  PaymentInitResponse,
  ScheduleItem,
  SearchPrefill,
  SearchResponse,
  TransportMode,
  User,
} from '../types';

interface SearchBookingViewProps {
  mode: TransportMode;
  locations: Record<TransportMode, LocationOption[]>;
  prefill: SearchPrefill | null;
  user: User | null;
  onNavigate: (view: AppView) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

const MODE_BANNERS: Record<
  TransportMode,
  { image: string; alt: string; tagline: string; demoKey: string }
> = {
  bus: {
    image: '/src/assets/images/mode_coach_bus_1796970138138.jpg',
    alt: 'Modern luxury intercity coach bus on an expressway at golden hour',
    tagline: 'Interactive 2-deck seat selection · Live boarding & dropping points · Instant SQL locking',
    demoKey: 'DEMO_ABHIBUS_SANDBOX_KEY',
  },
  train: {
    image: '/src/assets/images/mode_express_train_1796970139548.jpg',
    alt: 'High-speed passenger express train crossing a sunlit viaduct',
    tagline: 'Superfast & Vande Bharat corridors · Multi-class availability & transparent fare breakdown',
    demoKey: 'DEMO_RAIL_SANDBOX_KEY',
  },
  flight: {
    image: '/src/assets/images/mode_passenger_flight_1796970142269.jpg',
    alt: 'Commercial jet airliner cruising above golden-hour clouds',
    tagline: 'Direct domestic air corridors · Cabin fare comparison · Baggage allowance included',
    demoKey: 'DEMO_FLIGHT_GDS_SANDBOX_KEY',
  },
};

function chunkArray<T>(items: T[], size: number): T[][] {
  const rows: T[][] = [];
  for (let i = 0; i < items.length; i += size) {
    rows.push(items.slice(i, i + size));
  }
  return rows;
}

export const SearchBookingView: React.FC<SearchBookingViewProps> = ({
  mode,
  locations,
  prefill,
  user,
  onNavigate,
  onNotify,
}) => {
  const today = new Date().toISOString().split('T')[0];

  const [origin, setOrigin] = useState(prefill?.mode === mode ? prefill.origin : '');
  const [destination, setDestination] = useState(prefill?.mode === mode ? prefill.destination : '');
  const [journeyDate, setJourneyDate] = useState(prefill?.mode === mode && prefill.date ? prefill.date : today);
  const [returnDate, setReturnDate] = useState(prefill?.mode === mode && prefill.returnDate ? prefill.returnDate : '');
  const [passengersCount, setPassengersCount] = useState(prefill?.mode === mode ? prefill.passengers : 1);
  const [travelClass, setTravelClass] = useState(prefill?.mode === mode && prefill.travelClass ? prefill.travelClass : '');
  const [sortBy, setSortBy] = useState<'fare' | 'departure' | 'duration'>('fare');
  const [displayLayout, setDisplayLayout] = useState<'table' | 'cards'>('table');

  const [searchResult, setSearchResult] = useState<SearchResponse | null>(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');
  const [favMap, setFavMap] = useState<Record<number, boolean>>({});

  // Booking flow state
  const [selectedSchedule, setSelectedSchedule] = useState<ScheduleItem | null>(null);
  const [loadingDetail, setLoadingDetail] = useState(false);
  const [selectedSeats, setSelectedSeats] = useState<BusSeat[]>([]);
  const [selectedClassCode, setSelectedClassCode] = useState('');
  const [boardingPoint, setBoardingPoint] = useState('');
  const [droppingPoint, setDroppingPoint] = useState('');
  const [contactEmail, setContactEmail] = useState(user?.email || '');
  const [contactPhone, setContactPhone] = useState(user?.mobile_number || '');
  const [passengerList, setPassengerList] = useState<PassengerRecord[]>([
    { full_name: user?.full_name || '', age: 26, gender: 'Male', id_type: 'Government ID', id_last4: '' },
  ]);

  // Checkout / Payment Sandbox state
  const [createdBooking, setCreatedBooking] = useState<BookingDetail | null>(null);
  const [paymentMethod, setPaymentMethod] = useState('SANDBOX_UPI_LINK');
  const [paymentSession, setPaymentSession] = useState<PaymentInitResponse | null>(null);
  const [paymentVerdict, setPaymentVerdict] = useState<{
    verified: boolean;
    message: string;
  } | null>(null);
  const [submitting, setSubmitting] = useState(false);

  // Sync user contact info
  useEffect(() => {
    if (user) {
      setContactEmail((prev) => prev || user.email);
      setContactPhone((prev) => prev || user.mobile_number);
      setPassengerList((prev) =>
        prev.map((p, idx) => (idx === 0 && !p.full_name ? { ...p, full_name: user.full_name } : p))
      );
    }
  }, [user]);

  // Run search on mount or when mode / prefill changes
  useEffect(() => {
    const initOrigin = prefill?.mode === mode ? prefill.origin : '';
    const initDest = prefill?.mode === mode ? prefill.destination : '';
    const initDate = prefill?.mode === mode && prefill.date ? prefill.date : today;
    const initPax = prefill?.mode === mode ? prefill.passengers : 1;
    const initClass = prefill?.mode === mode && prefill.travelClass ? prefill.travelClass : '';

    setOrigin(initOrigin);
    setDestination(initDest);
    setJourneyDate(initDate);
    setPassengersCount(initPax);
    setTravelClass(initClass);
    setSelectedSchedule(null);
    setCreatedBooking(null);
    setPaymentSession(null);
    setPaymentVerdict(null);

    void executeSearch(initOrigin, initDest, initDate, initPax, initClass);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [mode, prefill]);

  const executeSearch = async (
    o = origin,
    d = destination,
    dt = journeyDate,
    pax = passengersCount,
    cls = travelClass
  ) => {
    setLoading(true);
    setError('');
    try {
      const res = await api.searchTravel(mode, {
        origin: o.trim(),
        destination: d.trim(),
        date: dt,
        passengers: pax,
        travel_class: cls,
      });
      setSearchResult(res);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Unable to fetch schedules.');
    } finally {
      setLoading(false);
    }
  };

  const handleSearchSubmit = (e: React.FormEvent) => {
    e.preventDefault();
    if (origin.trim() && destination.trim() && origin.trim().toLowerCase() === destination.trim().toLowerCase()) {
      setError('Origin and destination must be different.');
      return;
    }
    setSelectedSchedule(null);
    setCreatedBooking(null);
    void executeSearch();
  };

  const handleToggleFav = async (routeId: number) => {
    if (!user) {
      onNotify('error', 'Please sign in to save favourite routes.');
      return;
    }
    try {
      const res = await api.toggleFavouriteRoute(routeId);
      setFavMap((prev) => ({ ...prev, [routeId]: res.is_favourite }));
      onNotify('success', res.is_favourite ? 'Route added to your favourites.' : 'Route removed from favourites.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not update favourite route.');
    }
  };

  const openScheduleBooking = async (item: ScheduleItem) => {
    setLoadingDetail(true);
    setCreatedBooking(null);
    setPaymentSession(null);
    setPaymentVerdict(null);
    setSelectedSeats([]);
    try {
      const detail = await api.getScheduleDetail(mode, item.schedule_id);
      setSelectedSchedule({ ...detail, journey_date: journeyDate || detail.journey_date });
      setBoardingPoint(detail.boarding_points[0] || '');
      setDroppingPoint(detail.dropping_points[0] || '');
      if (detail.classes && detail.classes.length > 0) {
        setSelectedClassCode(detail.classes[0].code);
      } else {
        setSelectedClassCode('Standard');
      }
      const initialCount = mode === 'bus' ? 1 : passengersCount;
      setPassengerList(
        Array.from({ length: initialCount }, (_, idx) => ({
          full_name: idx === 0 && user ? user.full_name : '',
          age: 26,
          gender: 'Male',
          id_type: 'Government ID',
          id_last4: '',
        }))
      );
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not load schedule details.');
    } finally {
      setLoadingDetail(false);
    }
  };

  const toggleBusSeat = (seat: BusSeat) => {
    if (seat.is_booked) return;
    setSelectedSeats((prev) => {
      const exists = prev.some((s) => s.id === seat.id);
      let next: BusSeat[];
      if (exists) {
        next = prev.filter((s) => s.id !== seat.id);
      } else {
        if (prev.length >= 6) {
          onNotify('error', 'You can reserve up to 6 seats in a single booking.');
          return prev;
        }
        next = [...prev, seat];
      }
      const targetLen = Math.max(1, next.length);
      setPassengerList((curPax) => {
        const copy = [...curPax];
        while (copy.length < targetLen) {
          copy.push({ full_name: '', age: 25, gender: 'Male', id_type: 'Government ID', id_last4: '' });
        }
        return copy.slice(0, targetLen);
      });
      return next;
    });
  };

  const updatePassenger = (idx: number, field: keyof PassengerRecord, value: string | number) => {
    setPassengerList((prev) => prev.map((p, i) => (i === idx ? { ...p, [field]: value } : p)));
  };

  const computeEstimatedFare = () => {
    if (!selectedSchedule) return { subtotal: 0, taxes: 0, total: 0 };
    let subtotal = 0;
    if (mode === 'bus') {
      subtotal = selectedSeats.reduce((acc, s) => acc + s.fare, 0);
    } else {
      const matched = selectedSchedule.classes?.find((c) => c.code === selectedClassCode);
      const unit = matched ? matched.fare : selectedSchedule.base_fare;
      const mult = mode === 'flight' && returnDate ? 2 : 1;
      subtotal = unit * passengerList.length * mult;
    }
    const taxes = subtotal > 0 ? Math.round((subtotal * 0.05 + 49) * 100) / 100 : 0;
    return { subtotal, taxes, total: Math.round((subtotal + taxes) * 100) / 100 };
  };

  const handleCreateBooking = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user) {
      onNotify('error', 'Please sign in or register before completing a booking.');
      onNavigate('login');
      return;
    }
    if (!selectedSchedule) return;
    if (mode === 'bus' && selectedSeats.length === 0) {
      onNotify('error', 'Select at least one available seat from the deck layout.');
      return;
    }

    setSubmitting(true);
    try {
      const booking = await api.createBooking({
        schedule_id: selectedSchedule.schedule_id,
        journey_date: selectedSchedule.journey_date,
        return_date: mode === 'flight' ? returnDate : null,
        travel_class: selectedClassCode || 'Standard',
        boarding_point: boardingPoint,
        dropping_point: droppingPoint,
        seat_ids: mode === 'bus' ? selectedSeats.map((s) => s.id) : [],
        contact_email: contactEmail,
        contact_phone: contactPhone,
        passengers: passengerList,
      });
      setCreatedBooking(booking);
      onNotify('success', `Reservation ${booking.booking_reference} held. Verify payment in the sandbox gateway below.`);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Booking could not be created.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleInitiatePayment = async () => {
    if (!createdBooking) return;
    setSubmitting(true);
    setPaymentVerdict(null);
    try {
      const init = await api.initiatePayment(createdBooking.id, paymentMethod);
      setPaymentSession(init);
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Could not initiate sandbox payment.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleVerifyPayment = async (outcome: 'VERIFIED' | 'FAILED') => {
    if (!paymentSession) return;
    setSubmitting(true);
    try {
      const res = await api.verifyPayment({
        transaction_ref: paymentSession.transaction_ref,
        gateway_signature: paymentSession.gateway_signature,
        simulate_outcome: outcome,
      });
      setCreatedBooking(res.booking);
      setPaymentVerdict({
        verified: res.verified,
        message: res.verified
          ? res.provider_notice || 'Payment verified and booking confirmed.'
          : res.reason || 'Payment failed and seats were released.',
      });
      if (res.verified) {
        onNotify('success', `Booking ${res.booking.booking_reference} confirmed (${res.booking.booking_status}).`);
      } else {
        onNotify('error', res.reason || 'Sandbox payment failed.');
      }
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Payment verification failed.');
    } finally {
      setSubmitting(false);
    }
  };

  const sortedResults = [...(searchResult?.results || [])].sort((a, b) => {
    if (sortBy === 'fare') return a.base_fare - b.base_fare;
    if (sortBy === 'duration') return a.duration_mins - b.duration_mins;
    return a.departure_time.localeCompare(b.departure_time);
  });

  const ModeIcon = mode === 'bus' ? Bus : mode === 'train' ? TrainFront : Plane;
  const modeHeading =
    mode === 'bus'
      ? 'Intercity Bus Search & Seat Booking'
      : mode === 'train'
      ? 'Railway Schedules & Class Availability'
      : 'Domestic Flight Search & Fare Comparison';

  const modeLocations = locations[mode] || [];
  const farePreview = computeEstimatedFare();
  const activeStep = !selectedSchedule ? 1 : !createdBooking ? 2 : 3;

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 lg:px-8 py-8 sm:py-10">
      {/* Header & Back to Search Action */}
      <div className="flex flex-col md:flex-row md:items-end justify-between gap-4 mb-6">
        <div>
          <div className="flex items-center gap-2 text-xs font-medium text-blue-700 dark:text-blue-400">
            <ModeIcon className="w-4 h-4" />
            <span className="uppercase tracking-wide">{mode} Booking Module</span>
            <span aria-hidden="true">·</span>
            <span>{searchResult?.provider_mode || 'DEMO'} Provider</span>
          </div>
          <h1 className="mt-1 text-2xl sm:text-3xl font-display font-bold text-slate-900 dark:text-white tracking-tight">
            {modeHeading}
          </h1>
        </div>
        {selectedSchedule && (
          <button
            type="button"
            onClick={() => {
              setSelectedSchedule(null);
              setCreatedBooking(null);
              setPaymentSession(null);
              setPaymentVerdict(null);
              void executeSearch();
            }}
            className="inline-flex items-center gap-2 px-4 py-2 text-sm font-medium rounded-lg border border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer self-start"
          >
            <ArrowLeft className="w-4 h-4" />
            Back to Search Results
          </button>
        )}
      </div>

      {/* Selected Mode Photographic Header Banner */}
      <motion.div
        key={mode}
        initial={{ opacity: 0, y: 8 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
        className="mb-6 relative h-[170px] sm:h-[195px] rounded-xl overflow-hidden border border-slate-200 dark:border-slate-800 bg-gradient-to-br from-slate-900 via-blue-950 to-slate-950"
      >
        <img
          src={MODE_BANNERS[mode].image}
          alt={MODE_BANNERS[mode].alt}
          referrerPolicy="no-referrer"
          onError={(e) => {
            e.currentTarget.style.display = 'none';
          }}
          className="w-full h-full object-cover object-center"
        />
        <div className="absolute inset-0 bg-gradient-to-r from-[#07193D]/90 via-[#0A2558]/65 to-[#0A2558]/30" />
        <div className="absolute inset-0 p-5 sm:p-6 flex flex-col justify-between">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div
              role="tablist"
              aria-label="Switch Travel Mode"
              className="inline-flex items-center gap-1 p-1 rounded-lg bg-[#06132E]/80 border border-white/15"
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
                  onClick={() => onNavigate(id)}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md text-xs font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer ${
                    mode === id
                      ? 'bg-orange-500 text-white shadow-xs'
                      : 'text-slate-200 hover:text-white hover:bg-white/10'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5" />
                  {label}
                </button>
              ))}
            </div>
            <span className="font-num text-xs font-medium text-orange-300">
              {MODE_BANNERS[mode].demoKey}
            </span>
          </div>

          <div className="max-w-2xl">
            <h2 className="text-lg sm:text-xl font-display font-bold text-white tracking-tight">
              {selectedSchedule
                ? `${selectedSchedule.carrier_title} · ${selectedSchedule.origin_name} (${selectedSchedule.origin_code}) → ${selectedSchedule.destination_name} (${selectedSchedule.destination_code})`
                : modeHeading}
            </h2>
            <p className="mt-1 text-xs sm:text-sm text-slate-200/90">
              {selectedSchedule
                ? `Departure ${selectedSchedule.departure_time} · Arrival ${selectedSchedule.arrival_time} · ${selectedSchedule.duration_label}`
                : MODE_BANNERS[mode].tagline}
            </p>
          </div>
        </div>
      </motion.div>

      {/* Clear 3-Step Booking Usage Indicator */}
      <div className="mb-6 grid grid-cols-1 sm:grid-cols-3 gap-3">
        {[
          {
            num: '01',
            title: 'Select Schedule',
            desc: 'Compare timings, availability & fares',
            step: 1,
          },
          {
            num: '02',
            title: mode === 'bus' ? 'Pick Seats & Passengers' : 'Pick Class & Passengers',
            desc: mode === 'bus' ? 'Choose Lower/Upper deck berths' : 'Select cabin class & traveler info',
            step: 2,
          },
          {
            num: '03',
            title: 'Verify Payment & Ticket',
            desc: 'Sandbox checkout & PDF download',
            step: 3,
          },
        ].map((st) => {
          const done = activeStep > st.step;
          const current = activeStep === st.step;
          return (
            <div
              key={st.num}
              className={`rounded-xl border px-4 py-3 flex items-center gap-3 transition-colors ${
                current
                  ? 'bg-blue-50/80 dark:bg-blue-950/35 border-blue-600/70 dark:border-blue-500/70'
                  : done
                  ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-500/50'
                  : 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-800'
              }`}
            >
              <div
                className={`w-8 h-8 rounded-lg flex items-center justify-center font-num text-sm font-bold shrink-0 ${
                  current
                    ? 'bg-blue-700 text-white'
                    : done
                    ? 'bg-emerald-600 text-white'
                    : 'bg-slate-100 dark:bg-slate-800 text-slate-500 dark:text-slate-400'
                }`}
              >
                {done ? <Check className="w-4 h-4" /> : st.num}
              </div>
              <div className="min-w-0">
                <p
                  className={`text-xs font-display font-bold truncate ${
                    current
                      ? 'text-blue-900 dark:text-blue-200'
                      : done
                      ? 'text-emerald-900 dark:text-emerald-200'
                      : 'text-slate-800 dark:text-slate-200'
                  }`}
                >
                  {st.title}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{st.desc}</p>
              </div>
            </div>
          );
        })}
      </div>

      {/* Transparent Provider Notice (Mandatory LIVE vs DEMO distinction) */}
      {searchResult && (
        <div className="mb-6 px-4 py-3 rounded-xl bg-amber-50 dark:bg-amber-950/30 border border-amber-200 dark:border-amber-900/60 text-xs sm:text-sm text-amber-950 dark:text-amber-200 flex items-start justify-between gap-3 flex-wrap">
          <div className="flex items-start gap-2.5">
            <AlertCircle className="w-4 h-4 shrink-0 mt-0.5 text-amber-700 dark:text-amber-400" />
            <div>
              <span className="font-semibold">
                {searchResult.provider_mode} MODE — {searchResult.provider_name}:{' '}
              </span>
              <span>{searchResult.disclaimer}</span>
            </div>
          </div>
          <span className="font-num text-xs font-semibold text-amber-800 dark:text-amber-300">
            Active Key:{' '}
            {mode === 'bus'
              ? 'DEMO_ABHIBUS_SANDBOX_KEY'
              : mode === 'train'
              ? 'DEMO_RAIL_SANDBOX_KEY'
              : 'DEMO_FLIGHT_GDS_SANDBOX_KEY'}
          </span>
        </div>
      )}

      {/* Step 1: Search Form + Attractive Comparison Table / Cards */}
      {!selectedSchedule && (
        <>
          <form
            onSubmit={handleSearchSubmit}
            className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 mb-8 shadow-sm"
          >
            <div className="grid grid-cols-1 md:grid-cols-12 gap-3 items-end">
              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  {mode === 'train' ? 'Source Station' : mode === 'flight' ? 'From Airport' : 'Source City'}
                </label>
                <input
                  list={`search-origins-${mode}`}
                  value={origin}
                  onChange={(e) => setOrigin(e.target.value)}
                  placeholder="Any origin (e.g. Hyderabad)"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:border-blue-600 focus:outline-none"
                />
                <datalist id={`search-origins-${mode}`}>
                  {modeLocations.map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.code}
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="hidden md:flex md:col-span-1 justify-center pb-0.5">
                <button
                  type="button"
                  onClick={() => {
                    const o = origin;
                    setOrigin(destination);
                    setDestination(o);
                  }}
                  aria-label="Swap origin and destination"
                  className="w-9 h-9 inline-flex items-center justify-center rounded-lg border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
                >
                  <ArrowLeftRight className="w-4 h-4" />
                </button>
              </div>

              <div className="md:col-span-3">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  {mode === 'train' ? 'Destination Station' : mode === 'flight' ? 'To Airport' : 'Destination City'}
                </label>
                <input
                  list={`search-dests-${mode}`}
                  value={destination}
                  onChange={(e) => setDestination(e.target.value)}
                  placeholder="Any destination (e.g. Bengaluru)"
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white focus:border-blue-600 focus:outline-none"
                />
                <datalist id={`search-dests-${mode}`}>
                  {modeLocations.map((l) => (
                    <option key={l.code} value={l.name}>
                      {l.code}
                    </option>
                  ))}
                </datalist>
              </div>

              <div className="md:col-span-2">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                  Journey Date
                </label>
                <input
                  type="date"
                  min={today}
                  value={journeyDate}
                  onChange={(e) => setJourneyDate(e.target.value)}
                  className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-num font-medium text-slate-900 dark:text-white"
                />
              </div>

              <div className="md:col-span-1">
                <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Pax</label>
                <select
                  value={passengersCount}
                  onChange={(e) => setPassengersCount(Number(e.target.value))}
                  className="w-full h-10 px-2 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-num font-medium text-slate-900 dark:text-white"
                >
                  {[1, 2, 3, 4, 5, 6].map((n) => (
                    <option key={n} value={n}>
                      {n}
                    </option>
                  ))}
                </select>
              </div>

              <div className="md:col-span-2">
                <button
                  type="submit"
                  className="w-full h-10 px-4 inline-flex items-center justify-center gap-2 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                >
                  <Search className="w-4 h-4" />
                  Search
                </button>
              </div>
            </div>

            {mode === 'flight' && (
              <div className="mt-3 pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-4 text-xs">
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                  <span>Return Date (Round Trip):</span>
                  <input
                    type="date"
                    min={journeyDate}
                    value={returnDate}
                    onChange={(e) => setReturnDate(e.target.value)}
                    className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white font-num"
                  />
                </label>
                <label className="inline-flex items-center gap-2 text-slate-600 dark:text-slate-400">
                  <span>Cabin:</span>
                  <select
                    value={travelClass}
                    onChange={(e) => setTravelClass(e.target.value)}
                    className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-slate-900 dark:text-white"
                  >
                    <option value="">All Classes</option>
                    <option value="Economy">Economy</option>
                    <option value="Premium Economy">Premium Economy</option>
                    <option value="Business">Business</option>
                  </select>
                </label>
              </div>
            )}
          </form>

          {error && (
            <div className="mb-6 p-4 rounded-xl bg-red-50 dark:bg-red-950/30 border border-red-200 dark:border-red-900 text-sm text-red-800 dark:text-red-300">
              {error}
            </div>
          )}

          {/* Sort, View Mode Switcher & Result Counter Bar */}
          <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
            <p className="text-sm text-slate-600 dark:text-slate-400">
              Showing{' '}
              <span className="font-bold font-num text-base text-slate-900 dark:text-white">
                {sortedResults.length}
              </span>{' '}
              {mode} schedule{sortedResults.length === 1 ? '' : 's'}
              {origin || destination ? ` for ${origin || 'Any'} → ${destination || 'Any'}` : ' across all corridors'}
            </p>

            <div className="flex flex-wrap items-center gap-2.5">
              {/* Layout Toggle: Attractive Schedule Table vs Schedule Cards */}
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg text-xs">
                <button
                  type="button"
                  onClick={() => setDisplayLayout('table')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    displayLayout === 'table'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <Table2 className="w-3.5 h-3.5" />
                  Schedule Table
                </button>
                <button
                  type="button"
                  onClick={() => setDisplayLayout('cards')}
                  className={`inline-flex items-center gap-1.5 px-3 py-1.5 rounded-md font-semibold transition-colors cursor-pointer whitespace-nowrap ${
                    displayLayout === 'cards'
                      ? 'bg-white dark:bg-slate-900 text-blue-700 dark:text-blue-400 shadow-sm'
                      : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                  }`}
                >
                  <LayoutGrid className="w-3.5 h-3.5" />
                  Schedule Cards
                </button>
              </div>

              {/* Sort Controls */}
              <div className="inline-flex items-center gap-1 p-1 bg-slate-100 dark:bg-slate-800/80 rounded-lg text-xs">
                {(
                  [
                    { id: 'fare', label: 'Lowest Fare' },
                    { id: 'departure', label: 'Earliest' },
                    { id: 'duration', label: 'Fastest' },
                  ] as const
                ).map((opt) => (
                  <button
                    key={opt.id}
                    type="button"
                    onClick={() => setSortBy(opt.id)}
                    className={`px-3 py-1.5 rounded-md font-medium transition-colors cursor-pointer whitespace-nowrap ${
                      sortBy === opt.id
                        ? 'bg-white dark:bg-slate-900 text-slate-900 dark:text-white shadow-sm'
                        : 'text-slate-600 dark:text-slate-400 hover:text-slate-900 dark:hover:text-white'
                    }`}
                  >
                    {opt.label}
                  </button>
                ))}
              </div>
            </div>
          </div>

          {/* Loading Skeletons */}
          {loading ? (
            <div className="space-y-3">
              {[1, 2, 3].map((k) => (
                <div
                  key={k}
                  className="h-24 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 animate-pulse"
                />
              ))}
            </div>
          ) : sortedResults.length === 0 ? (
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-10 text-center">
              <p className="text-base font-display font-semibold text-slate-900 dark:text-white">
                No {mode} schedules matched those filters.
              </p>
              <p className="mt-1.5 text-sm text-slate-500 dark:text-slate-400">
                Try clearing the origin/destination filter to browse all available corridors in the database.
              </p>
              <button
                type="button"
                onClick={() => {
                  setOrigin('');
                  setDestination('');
                  setTravelClass('');
                  void executeSearch('', '', journeyDate, passengersCount, '');
                }}
                className="mt-4 px-4 py-2 rounded-lg bg-blue-700 text-white text-sm font-semibold cursor-pointer"
              >
                Show All {mode.charAt(0).toUpperCase() + mode.slice(1)} Routes
              </button>
            </div>
          ) : displayLayout === 'table' ? (
            /* Attractive Animated Schedule Comparison Table */
            <motion.div
              key={`table-${mode}-${sortBy}`}
              initial={{ opacity: 0, y: 10 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ duration: 0.24, ease: [0.16, 1, 0.3, 1] }}
              className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 overflow-hidden shadow-sm"
            >
              <div className="overflow-x-auto">
                <table className="w-full text-left border-collapse">
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-950/70 border-b border-slate-200 dark:border-slate-800 text-xs font-semibold text-slate-600 dark:text-slate-400">
                      <th className="py-3.5 px-5">Carrier &amp; Details</th>
                      <th className="py-3.5 px-4">Departure</th>
                      <th className="py-3.5 px-4 text-center">Corridor &amp; Duration</th>
                      <th className="py-3.5 px-4">Arrival</th>
                      <th className="py-3.5 px-4 text-right">Seats Left</th>
                      <th className="py-3.5 px-4 text-right">Starting Fare</th>
                      <th className="py-3.5 px-5 text-right">Action</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-slate-100 dark:divide-slate-800/80">
                    {sortedResults.map((item, idx) => (
                      <motion.tr
                        key={item.schedule_id}
                        initial={{ opacity: 0, y: 8 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.22, delay: Math.min(idx * 0.04, 0.28), ease: [0.16, 1, 0.3, 1] }}
                        className="group hover:bg-blue-50/50 dark:hover:bg-blue-950/20 transition-colors"
                      >
                        <td className="py-4 px-5 align-middle">
                          <div className="flex items-center gap-2 text-[11px] text-slate-500 dark:text-slate-400">
                            <span className="font-semibold text-amber-700 dark:text-amber-400">
                              {item.provider_mode}
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{item.bus_type || item.train_type || item.aircraft_model}</span>
                          </div>
                          <p className="mt-0.5 text-sm sm:text-base font-display font-bold text-slate-900 dark:text-white group-hover:text-blue-700 dark:group-hover:text-blue-400 transition-colors">
                            {item.carrier_title}
                          </p>
                          <div className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-slate-500 dark:text-slate-400">
                            {mode === 'bus' && item.rating && (
                              <>
                                <span className="font-num font-semibold text-emerald-700 dark:text-emerald-400">
                                  {item.rating.toFixed(1)} / 5.0
                                </span>
                                <span aria-hidden="true">·</span>
                                <span>{(item.amenities || []).slice(0, 3).join(', ')}</span>
                              </>
                            )}
                            {mode === 'train' && (
                              <span>
                                Runs {item.runs_on} · {item.pantry_available ? 'Pantry Car' : 'No Pantry'}
                              </span>
                            )}
                            {mode === 'flight' && (
                              <span>
                                Cabin {item.cabin_baggage_kg} kg · Check-in {item.checkin_baggage_kg} kg
                              </span>
                            )}
                          </div>
                          {item.classes && item.classes.length > 0 && (
                            <div className="mt-2 flex flex-wrap items-center gap-x-3 gap-y-1 text-[11px] text-slate-600 dark:text-slate-300">
                              {item.classes.map((cls) => (
                                <span key={cls.code}>
                                  <span className="font-semibold">{cls.code}</span>{' '}
                                  <span className="font-num font-bold text-slate-900 dark:text-white">
                                    ₹{cls.fare.toLocaleString('en-IN')}
                                  </span>
                                </span>
                              ))}
                            </div>
                          )}
                        </td>

                        <td className="py-4 px-4 align-middle whitespace-nowrap">
                          <p className="text-xl font-bold font-num text-slate-900 dark:text-white">
                            {item.departure_time}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.origin_name}{' '}
                            <span className="font-num font-semibold text-slate-700 dark:text-slate-300">
                              ({item.origin_code})
                            </span>
                          </p>
                        </td>

                        <td className="py-4 px-4 align-middle text-center min-w-[140px]">
                          <p className="text-xs font-num font-semibold text-slate-700 dark:text-slate-300">
                            {item.duration_label}
                          </p>
                          <div className="my-1.5 flex items-center gap-1.5">
                            <span className="w-2 h-2 rounded-full border-2 border-blue-600 shrink-0" />
                            <span className="flex-1 h-0.5 bg-gradient-to-r from-blue-600/80 via-blue-400 to-emerald-500/80 rounded-full" />
                            <ModeIcon className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                            <span className="flex-1 h-0.5 bg-gradient-to-r from-blue-400 to-emerald-600 rounded-full" />
                            <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                          </div>
                          <p className="text-[11px] font-num text-slate-500 dark:text-slate-400">
                            {item.distance_km} km direct
                          </p>
                        </td>

                        <td className="py-4 px-4 align-middle whitespace-nowrap">
                          <p className="text-xl font-bold font-num text-slate-900 dark:text-white">
                            {item.arrival_time}
                          </p>
                          <p className="text-xs text-slate-500 dark:text-slate-400">
                            {item.destination_name}{' '}
                            <span className="font-num font-semibold text-slate-700 dark:text-slate-300">
                              ({item.destination_code})
                            </span>
                          </p>
                        </td>

                        <td className="py-4 px-4 align-middle text-right whitespace-nowrap">
                          <p className="text-lg font-bold font-num text-emerald-700 dark:text-emerald-400">
                            {item.available_seats}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">available</p>
                        </td>

                        <td className="py-4 px-4 align-middle text-right whitespace-nowrap">
                          <p className="text-2xl font-extrabold font-num text-slate-900 dark:text-white">
                            ₹{item.base_fare.toLocaleString('en-IN')}
                          </p>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400">per traveler</p>
                        </td>

                        <td className="py-4 px-5 align-middle text-right whitespace-nowrap">
                          <div className="inline-flex items-center gap-2">
                            <button
                              type="button"
                              onClick={() => handleToggleFav(item.route_id)}
                              aria-label="Save route as favourite"
                              className={`w-9 h-9 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                                favMap[item.route_id]
                                  ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400'
                                  : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                              }`}
                            >
                              <Bookmark className="w-4 h-4" />
                            </button>
                            <motion.button
                              type="button"
                              whileHover={{ scale: 1.02 }}
                              whileTap={{ scale: 0.97 }}
                              onClick={() => void openScheduleBooking(item)}
                              disabled={loadingDetail}
                              className="px-4 py-2 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-xs sm:text-sm font-semibold transition-colors whitespace-nowrap cursor-pointer"
                            >
                              {mode === 'bus' ? 'Select Seats' : mode === 'train' ? 'Select Class' : 'Review & Book'}
                            </motion.button>
                          </div>
                        </td>
                      </motion.tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </motion.div>
          ) : (
            /* Attractive Animated Schedule Cards View */
            <div className="space-y-4">
              {sortedResults.map((item, idx) => (
                <motion.article
                  key={item.schedule_id}
                  initial={{ opacity: 0, y: 12 }}
                  animate={{ opacity: 1, y: 0 }}
                  transition={{ duration: 0.24, delay: Math.min(idx * 0.05, 0.25), ease: [0.16, 1, 0.3, 1] }}
                  whileHover={{ y: -2 }}
                  className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-5 sm:p-6 shadow-xs hover:shadow-md hover:border-blue-500/70 dark:hover:border-blue-500/70 transition-all"
                >
                  <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-center">
                    {/* Carrier info */}
                    <div className="lg:col-span-4">
                      <div className="flex items-center gap-2 text-xs text-slate-500 dark:text-slate-400">
                        <span className="font-semibold text-amber-700 dark:text-amber-400">
                          {item.provider_mode}
                        </span>
                        <span aria-hidden="true">·</span>
                        <span>{item.bus_type || item.train_type || item.aircraft_model}</span>
                      </div>
                      <h2 className="mt-1 text-lg font-display font-bold text-slate-900 dark:text-white">
                        {item.carrier_title}
                      </h2>
                      <div className="mt-1.5 flex flex-wrap items-center gap-x-2 gap-y-1 text-xs text-slate-500 dark:text-slate-400">
                        {mode === 'bus' && item.rating && (
                          <>
                            <span className="font-num font-semibold text-emerald-700 dark:text-emerald-400">
                              Rating {item.rating.toFixed(1)} / 5.0
                            </span>
                            <span aria-hidden="true">·</span>
                            <span>{(item.amenities || []).slice(0, 3).join(', ')}</span>
                          </>
                        )}
                        {mode === 'train' && (
                          <>
                            <span>Runs: {item.runs_on}</span>
                            <span aria-hidden="true">·</span>
                            <span>{item.pantry_available ? 'Pantry Car Available' : 'No Pantry'}</span>
                          </>
                        )}
                        {mode === 'flight' && (
                          <>
                            <span>Cabin {item.cabin_baggage_kg} kg</span>
                            <span aria-hidden="true">·</span>
                            <span>Check-in {item.checkin_baggage_kg} kg</span>
                          </>
                        )}
                      </div>
                    </div>

                    {/* Visual Corridor & Timing */}
                    <div className="lg:col-span-4 flex items-center justify-between gap-4">
                      <div>
                        <p className="text-2xl font-extrabold font-num text-slate-900 dark:text-white">
                          {item.departure_time}
                        </p>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          {item.origin_name} ({item.origin_code})
                        </p>
                      </div>
                      <div className="flex-1 text-center px-2">
                        <p className="text-xs font-num font-semibold text-slate-600 dark:text-slate-300 inline-flex items-center gap-1">
                          <Clock className="w-3 h-3" />
                          {item.duration_label}
                        </p>
                        <div className="my-1.5 flex items-center gap-1.5">
                          <span className="w-2 h-2 rounded-full border-2 border-blue-600 shrink-0" />
                          <span className="flex-1 h-0.5 bg-gradient-to-r from-blue-600 to-emerald-500 rounded-full" />
                          <ModeIcon className="w-3.5 h-3.5 text-blue-700 dark:text-blue-400 shrink-0" />
                          <span className="flex-1 h-0.5 bg-gradient-to-r from-blue-500 to-emerald-600 rounded-full" />
                          <span className="w-2 h-2 rounded-full bg-emerald-600 shrink-0" />
                        </div>
                        <p className="text-[11px] font-num text-slate-500 dark:text-slate-400">
                          {item.distance_km} km
                        </p>
                      </div>
                      <div className="text-right">
                        <p className="text-2xl font-extrabold font-num text-slate-900 dark:text-white">
                          {item.arrival_time}
                        </p>
                        <p className="text-xs font-medium text-slate-600 dark:text-slate-400">
                          {item.destination_name} ({item.destination_code})
                        </p>
                      </div>
                    </div>

                    {/* Availability, Fare & Action */}
                    <div className="lg:col-span-4 flex flex-col sm:flex-row lg:flex-col xl:flex-row items-start sm:items-center lg:items-end xl:items-center justify-between lg:justify-end gap-4 pt-4 lg:pt-0 border-t lg:border-t-0 border-slate-100 dark:border-slate-800">
                      <div className="lg:text-right">
                        <p className="text-xs text-slate-500 dark:text-slate-400">
                          <span className="font-num font-bold text-sm text-emerald-700 dark:text-emerald-400">
                            {item.available_seats}
                          </span>{' '}
                          seats available
                        </p>
                        <p className="text-2xl font-extrabold font-num text-slate-900 dark:text-white">
                          ₹{item.base_fare.toLocaleString('en-IN')}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400">per traveler · excl. taxes</p>
                      </div>

                      <div className="flex items-center gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() => handleToggleFav(item.route_id)}
                          aria-label="Save route as favourite"
                          className={`w-10 h-10 inline-flex items-center justify-center rounded-lg border transition-colors cursor-pointer ${
                            favMap[item.route_id]
                              ? 'border-blue-600 bg-blue-50 dark:bg-blue-950/50 text-blue-700 dark:text-blue-400'
                              : 'border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white'
                          }`}
                        >
                          <Bookmark className="w-4 h-4" />
                        </button>
                        <motion.button
                          type="button"
                          whileHover={{ scale: 1.02 }}
                          whileTap={{ scale: 0.97 }}
                          onClick={() => void openScheduleBooking(item)}
                          disabled={loadingDetail}
                          className="px-4 py-2.5 rounded-lg bg-blue-700 hover:bg-blue-800 dark:bg-blue-600 dark:hover:bg-blue-500 text-white text-sm font-semibold transition-colors whitespace-nowrap shrink-0 cursor-pointer"
                        >
                          {mode === 'bus' ? 'Select Seats' : mode === 'train' ? 'Select Class' : 'Review & Book'}
                        </motion.button>
                      </div>
                    </div>
                  </div>

                  {/* Train / Flight Class Preview Strip */}
                  {item.classes && item.classes.length > 0 && (
                    <div className="mt-4 pt-4 border-t border-slate-100 dark:border-slate-800 grid grid-cols-1 sm:grid-cols-3 gap-3">
                      {item.classes.map((cls) => (
                        <div
                          key={cls.code}
                          className="flex items-center justify-between px-3.5 py-2.5 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 text-xs"
                        >
                          <div>
                            <p className="font-semibold text-slate-900 dark:text-white">
                              {cls.code} {cls.name ? `· ${cls.name}` : ''}
                            </p>
                            <p className="text-slate-500 dark:text-slate-400 mt-0.5">
                              {cls.status || cls.refundable || 'Available'} ({cls.available} left)
                            </p>
                          </div>
                          <p className="font-num font-bold text-base text-slate-900 dark:text-white">
                            ₹{cls.fare.toLocaleString('en-IN')}
                          </p>
                        </div>
                      ))}
                    </div>
                  )}
                </motion.article>
              ))}
            </div>
          )}
        </>
      )}

      {/* Steps 2 & 3: Selected Schedule — Seat/Class Selection + Passenger Form + Payment Sandbox */}
      {selectedSchedule && (
        <motion.div
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.25, ease: [0.16, 1, 0.3, 1] }}
          className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start"
        >
          {/* Left 8 cols */}
          <div className="lg:col-span-8 space-y-6">
            {/* Attractive Itinerary Summary Box */}
            <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
              <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                <span className="font-semibold text-amber-700 dark:text-amber-400">
                  {selectedSchedule.provider_mode} SCHEDULE · {selectedSchedule.provider_name}
                </span>
                <span className="font-num font-semibold text-slate-700 dark:text-slate-300">
                  {selectedSchedule.journey_date}
                </span>
              </div>
              <div className="mt-3 flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div>
                  <h2 className="text-xl font-display font-bold text-slate-900 dark:text-white">
                    {selectedSchedule.origin_name} ({selectedSchedule.origin_code}) → {selectedSchedule.destination_name}{' '}
                    ({selectedSchedule.destination_code})
                  </h2>
                  <p className="mt-1 text-sm text-slate-600 dark:text-slate-400">
                    {selectedSchedule.carrier_title} · {selectedSchedule.duration_label}
                  </p>
                </div>
                <div className="flex items-center gap-4 bg-slate-50 dark:bg-slate-950/70 px-4 py-2.5 rounded-lg border border-slate-200 dark:border-slate-800 shrink-0">
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase">Depart</p>
                    <p className="text-lg font-num font-extrabold text-slate-900 dark:text-white">
                      {selectedSchedule.departure_time}
                    </p>
                  </div>
                  <span className="text-slate-300 dark:text-slate-700">→</span>
                  <div>
                    <p className="text-[10px] text-slate-500 uppercase">Arrive</p>
                    <p className="text-lg font-num font-extrabold text-slate-900 dark:text-white">
                      {selectedSchedule.arrival_time}
                    </p>
                  </div>
                </div>
              </div>
            </div>

            {!createdBooking ? (
              <form onSubmit={handleCreateBooking} className="space-y-6">
                {/* Interactive Bus Seat Layout with Real Aisle Walkway & Animated Seat Boxes */}
                {mode === 'bus' && selectedSchedule.seats && (
                  <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-5">
                      <div>
                        <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                          Interactive Bus Seat &amp; Sleeper Map
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          Tap up to 6 seats to reserve. Selected berths animate into your live fare breakdown.
                        </p>
                      </div>
                      <div className="flex flex-wrap items-center gap-4 text-xs text-slate-600 dark:text-slate-400">
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3.5 h-3.5 rounded border border-slate-400 bg-white dark:bg-slate-950" />
                          Available
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3.5 h-3.5 rounded bg-blue-700" />
                          Selected
                        </span>
                        <span className="inline-flex items-center gap-1.5">
                          <span className="w-3.5 h-3.5 rounded bg-slate-300 dark:bg-slate-700" />
                          Booked
                        </span>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                      {(['lower', 'upper'] as const).map((deck) => {
                        const deckSeats = selectedSchedule.seats!.filter((s) => s.deck === deck);
                        const perRow = deck === 'lower' ? 4 : 3;
                        const rows = chunkArray(deckSeats, perRow);
                        return (
                          <div
                            key={deck}
                            className="p-4 rounded-xl bg-slate-50 dark:bg-slate-950/75 border border-slate-200 dark:border-slate-800"
                          >
                            {/* Cabin Front Header */}
                            <div className="flex items-center justify-between mb-4 pb-3 border-b border-slate-200 dark:border-slate-800">
                              <div>
                                <p className="text-xs font-bold uppercase tracking-wide text-slate-800 dark:text-slate-200">
                                  {deck === 'lower' ? 'Lower Deck (2 + 2 Seating)' : 'Upper Deck (1 + 2 Sleeper)'}
                                </p>
                                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                                  {deckSeats.filter((s) => !s.is_booked).length} of {deckSeats.length} open
                                </p>
                              </div>
                              <div className="px-2.5 py-1 rounded-md bg-slate-200/80 dark:bg-slate-800 text-[11px] font-num font-semibold text-slate-700 dark:text-slate-300">
                                {deck === 'lower' ? 'Driver Cabin ↑' : 'Front Cabin ↑'}
                              </div>
                            </div>

                            {/* Seat Rows with True Center Aisle Gap */}
                            <div className="space-y-2.5">
                              {rows.map((row, rIdx) => (
                                <div
                                  key={`${deck}-r-${rIdx}`}
                                  className={`grid gap-2 items-center ${
                                    deck === 'lower'
                                      ? 'grid-cols-[1fr_1fr_18px_1fr_1fr]'
                                      : 'grid-cols-[1fr_20px_1fr_1fr]'
                                  }`}
                                >
                                  {row.map((seat, cIdx) => {
                                    const isSel = selectedSeats.some((s) => s.id === seat.id);
                                    const showAisleAfter = (deck === 'lower' && cIdx === 1) || (deck === 'upper' && cIdx === 0);
                                    return (
                                      <React.Fragment key={seat.id}>
                                        <motion.button
                                          type="button"
                                          disabled={seat.is_booked}
                                          whileHover={seat.is_booked ? undefined : { y: -2, scale: 1.03 }}
                                          whileTap={seat.is_booked ? undefined : { scale: 0.95 }}
                                          transition={{ duration: 0.14 }}
                                          onClick={() => toggleBusSeat(seat)}
                                          title={`Seat ${seat.seat_number} · ₹${seat.fare} (${
                                            seat.is_booked ? 'Booked' : 'Available'
                                          })`}
                                          className={`relative rounded-lg border text-center transition-colors ${
                                            deck === 'upper' ? 'py-3 px-1.5' : 'py-2.5 px-1.5'
                                          } ${
                                            seat.is_booked
                                              ? 'bg-slate-200/90 dark:bg-slate-800/90 border-slate-300 dark:border-slate-700 text-slate-400 dark:text-slate-500 cursor-not-allowed'
                                              : isSel
                                              ? 'bg-blue-700 border-blue-700 text-white shadow-md shadow-blue-700/25 cursor-pointer'
                                              : 'bg-white dark:bg-slate-900 border-slate-300 dark:border-slate-700 text-slate-900 dark:text-slate-100 hover:border-blue-600 hover:bg-blue-50/40 dark:hover:bg-blue-950/30 cursor-pointer'
                                          }`}
                                        >
                                          {/* Visual Headrest / Sleeper Pillow Accent */}
                                          <span
                                            aria-hidden="true"
                                            className={`block mx-auto mb-1.5 h-1 rounded-full ${
                                              deck === 'upper' ? 'w-8' : 'w-6'
                                            } ${
                                              seat.is_booked
                                                ? 'bg-slate-300 dark:bg-slate-700'
                                                : isSel
                                                ? 'bg-blue-300'
                                                : 'bg-slate-300 dark:bg-slate-600'
                                            }`}
                                          />
                                          <div className="text-xs font-num font-bold leading-none">
                                            {seat.seat_number}
                                          </div>
                                          <div
                                            className={`text-[10px] font-num font-medium mt-1 leading-none ${
                                              isSel ? 'text-blue-100' : 'text-slate-500 dark:text-slate-400'
                                            }`}
                                          >
                                            {seat.is_booked ? 'Taken' : `₹${seat.fare}`}
                                          </div>
                                        </motion.button>
                                        {showAisleAfter && (
                                          <div
                                            aria-hidden="true"
                                            className="flex items-center justify-center text-[9px] text-slate-300 dark:text-slate-700 select-none"
                                          >
                                            {rIdx === Math.floor(rows.length / 2) ? '·' : ''}
                                          </div>
                                        )}
                                      </React.Fragment>
                                    );
                                  })}
                                </div>
                              ))}
                            </div>
                          </div>
                        );
                      })}
                    </div>

                    {/* Boarding & Dropping */}
                    <div className="mt-6 grid grid-cols-1 sm:grid-cols-2 gap-4">
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                          Boarding Point
                        </label>
                        <select
                          value={boardingPoint}
                          onChange={(e) => setBoardingPoint(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                        >
                          {selectedSchedule.boarding_points.map((bp) => (
                            <option key={bp} value={bp}>
                              {bp}
                            </option>
                          ))}
                        </select>
                      </div>
                      <div>
                        <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                          Dropping Point
                        </label>
                        <select
                          value={droppingPoint}
                          onChange={(e) => setDroppingPoint(e.target.value)}
                          className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                        >
                          {selectedSchedule.dropping_points.map((dp) => (
                            <option key={dp} value={dp}>
                              {dp}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>
                  </div>
                )}

                {/* Train / Flight Class Selection Boxes */}
                {mode !== 'bus' && selectedSchedule.classes && (
                  <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 shadow-xs">
                    <div className="flex flex-wrap items-center justify-between gap-3 mb-4">
                      <div>
                        <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                          Select {mode === 'train' ? 'Coach Class' : 'Cabin Fare Option'}
                        </h3>
                        <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                          {mode === 'train'
                            ? 'Demo railway inventory — actual PNR reservation only occurs with an authorized railway API.'
                            : 'Flight search and order confirmation are executed as distinct backend operations.'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 text-xs">
                        <label className="text-slate-600 dark:text-slate-400">Travelers:</label>
                        <select
                          value={passengerList.length}
                          onChange={(e) => {
                            const count = Number(e.target.value);
                            setPassengerList((cur) => {
                              const copy = [...cur];
                              while (copy.length < count) {
                                copy.push({
                                  full_name: '',
                                  age: 26,
                                  gender: 'Male',
                                  id_type: 'Government ID',
                                  id_last4: '',
                                });
                              }
                              return copy.slice(0, count);
                            });
                          }}
                          className="h-8 px-2.5 rounded-md border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 font-num font-semibold text-slate-900 dark:text-white"
                        >
                          {[1, 2, 3, 4, 5, 6].map((n) => (
                            <option key={n} value={n}>
                              {n}
                            </option>
                          ))}
                        </select>
                      </div>
                    </div>

                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3.5">
                      {selectedSchedule.classes.map((cls) => {
                        const active = selectedClassCode === cls.code;
                        return (
                          <motion.button
                            key={cls.code}
                            type="button"
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setSelectedClassCode(cls.code)}
                            className={`text-left p-4 rounded-xl border transition-all cursor-pointer ${
                              active
                                ? 'border-blue-700 bg-blue-50/80 dark:bg-blue-950/40 dark:border-blue-500 shadow-sm'
                                : 'border-slate-200 dark:border-slate-800 hover:border-blue-400'
                            }`}
                          >
                            <div className="flex items-center justify-between">
                              <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                                {cls.code}
                              </span>
                              <span className="font-num font-extrabold text-lg text-blue-700 dark:text-blue-400">
                                ₹{cls.fare.toLocaleString('en-IN')}
                              </span>
                            </div>
                            {cls.name && (
                              <p className="text-xs text-slate-600 dark:text-slate-400 mt-1">{cls.name}</p>
                            )}
                            <p className="text-[11px] font-num font-medium text-emerald-700 dark:text-emerald-400 mt-2">
                              {cls.status || cls.refundable || 'Available'} · {cls.available} seats
                            </p>
                          </motion.button>
                        );
                      })}
                    </div>
                  </div>
                )}

                {/* Passenger Details Form */}
                <div className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-5 shadow-xs">
                  <div>
                    <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                      Passenger &amp; Contact Information
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      Enter traveler names matching government-issued photo identification.
                    </p>
                  </div>

                  <div className="space-y-4">
                    {passengerList.map((pax, idx) => (
                      <motion.div
                        key={idx}
                        initial={{ opacity: 0, y: 6 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{ duration: 0.18 }}
                        className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800"
                      >
                        <div className="flex items-center justify-between mb-3 text-xs font-semibold text-slate-700 dark:text-slate-300">
                          <span>Passenger #{idx + 1}</span>
                          {mode === 'bus' && selectedSeats[idx] && (
                            <span className="font-num font-bold text-blue-700 dark:text-blue-400">
                              Seat {selectedSeats[idx].seat_number} · ₹{selectedSeats[idx].fare}
                            </span>
                          )}
                        </div>
                        <div className="grid grid-cols-1 sm:grid-cols-12 gap-3">
                          <div className="sm:col-span-5">
                            <label className="block text-[11px] text-slate-500 mb-1">Full Name</label>
                            <input
                              required
                              value={pax.full_name}
                              onChange={(e) => updatePassenger(idx, 'full_name', e.target.value)}
                              placeholder="Full name as on ID"
                              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-slate-500 mb-1">Age</label>
                            <input
                              type="number"
                              required
                              min={1}
                              max={115}
                              value={pax.age}
                              onChange={(e) => updatePassenger(idx, 'age', Number(e.target.value))}
                              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-num font-semibold text-slate-900 dark:text-white"
                            />
                          </div>
                          <div className="sm:col-span-3">
                            <label className="block text-[11px] text-slate-500 mb-1">Gender</label>
                            <select
                              value={pax.gender}
                              onChange={(e) => updatePassenger(idx, 'gender', e.target.value)}
                              className="w-full h-10 px-2.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm text-slate-900 dark:text-white"
                            >
                              <option value="Male">Male</option>
                              <option value="Female">Female</option>
                              <option value="Non-binary">Non-binary</option>
                              <option value="Other">Other</option>
                            </select>
                          </div>
                          <div className="sm:col-span-2">
                            <label className="block text-[11px] text-slate-500 mb-1">ID Last 4</label>
                            <input
                              maxLength={6}
                              value={pax.id_last4 || ''}
                              onChange={(e) => updatePassenger(idx, 'id_last4', e.target.value)}
                              placeholder="4821"
                              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 text-sm font-num font-semibold text-slate-900 dark:text-white"
                            />
                          </div>
                        </div>
                      </motion.div>
                    ))}
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 pt-2 border-t border-slate-200 dark:border-slate-800">
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Ticket Delivery Email
                      </label>
                      <input
                        type="email"
                        required
                        value={contactEmail}
                        onChange={(e) => setContactEmail(e.target.value)}
                        placeholder="traveler@example.com"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
                      />
                    </div>
                    <div>
                      <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
                        Contact Mobile Number
                      </label>
                      <input
                        required
                        value={contactPhone}
                        onChange={(e) => setContactPhone(e.target.value)}
                        placeholder="+91 9876543210"
                        className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-num font-medium text-slate-900 dark:text-white"
                      />
                    </div>
                  </div>

                  <motion.button
                    type="submit"
                    whileHover={{ scale: 1.01 }}
                    whileTap={{ scale: 0.98 }}
                    disabled={submitting || (mode === 'bus' && selectedSeats.length === 0)}
                    className="w-full sm:w-auto px-6 py-3 rounded-lg bg-blue-700 hover:bg-blue-800 disabled:opacity-50 text-white text-sm font-semibold transition-colors cursor-pointer"
                  >
                    {submitting
                      ? 'Reserving Inventory...'
                      : user
                      ? 'Hold Reservation & Proceed to Sandbox Payment'
                      : 'Sign In to Reserve & Pay'}
                  </motion.button>
                </div>
              </form>
            ) : (
              /* Payment Sandbox Verification Module */
              <motion.div
                initial={{ opacity: 0, y: 10 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.24 }}
                className="bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 space-y-6 shadow-xs"
              >
                <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-200 dark:border-slate-800">
                  <div>
                    <p className="text-xs font-semibold text-blue-700 dark:text-blue-400">
                      Payment Sandbox Verification
                    </p>
                    <h3 className="mt-1 text-xl font-display font-bold text-slate-900 dark:text-white">
                      Booking Reference:{' '}
                      <span className="font-num text-blue-700 dark:text-blue-400">
                        {createdBooking.booking_reference}
                      </span>
                    </h3>
                    <p className="mt-1 text-xs text-slate-500 dark:text-slate-400">
                      Booking Status:{' '}
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {createdBooking.booking_status}
                      </span>{' '}
                      · Payment Status:{' '}
                      <span className="font-semibold text-slate-900 dark:text-white">
                        {createdBooking.payment_status}
                      </span>
                    </p>
                  </div>
                  <div className="text-right">
                    <p className="text-xs text-slate-500">Total Payable</p>
                    <p className="text-3xl font-num font-extrabold text-slate-900 dark:text-white">
                      ₹{createdBooking.total_fare.toLocaleString('en-IN')}
                    </p>
                  </div>
                </div>

                {/* Security Assurance Note */}
                <div className="p-4 rounded-lg bg-slate-50 dark:bg-slate-950/60 border border-slate-200 dark:border-slate-800 flex items-start gap-3 text-xs text-slate-600 dark:text-slate-300">
                  <Lock className="w-4 h-4 shrink-0 text-blue-700 dark:text-blue-400 mt-0.5" />
                  <p>
                    <strong>Zero Sensitive Credential Storage:</strong> TripSphere uses an HMAC-signed payment sandbox.
                    We never ask for or store your UPI PIN, OTP, banking password, or raw card numbers. A booking is
                    only confirmed after the payment gateway verifies the transaction.
                  </p>
                </div>

                {createdBooking.payment_status !== 'VERIFIED' && !paymentSession && (
                  <div className="space-y-4">
                    <div>
                      <label className="block text-xs font-semibold text-slate-700 dark:text-slate-300 mb-2">
                        Choose Sandbox Payment Method
                      </label>
                      <div className="grid grid-cols-1 sm:grid-cols-3 gap-3">
                        {[
                          { id: 'SANDBOX_UPI_LINK', label: 'Sandbox UPI Intent', note: 'Tokenized app redirect' },
                          { id: 'SANDBOX_CARD_TOKEN', label: 'Tokenized Card', note: 'Gateway hosted token' },
                          { id: 'SANDBOX_NETBANKING', label: 'Sandbox NetBanking', note: 'Redirect authorization' },
                        ].map((m) => (
                          <motion.button
                            key={m.id}
                            type="button"
                            whileHover={{ y: -2 }}
                            whileTap={{ scale: 0.98 }}
                            onClick={() => setPaymentMethod(m.id)}
                            className={`text-left p-3.5 rounded-lg border transition-colors cursor-pointer ${
                              paymentMethod === m.id
                                ? 'border-blue-700 bg-blue-50/70 dark:bg-blue-950/40 dark:border-blue-500'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <p className="text-sm font-semibold text-slate-900 dark:text-white">{m.label}</p>
                            <p className="text-xs text-slate-500 mt-0.5">{m.note}</p>
                          </motion.button>
                        ))}
                      </div>
                    </div>

                    <motion.button
                      type="button"
                      whileHover={{ scale: 1.01 }}
                      whileTap={{ scale: 0.98 }}
                      disabled={submitting}
                      onClick={() => void handleInitiatePayment()}
                      className="px-6 py-3 rounded-lg bg-blue-700 hover:bg-blue-800 text-white text-sm font-semibold transition-colors cursor-pointer"
                    >
                      {submitting ? 'Creating Signed Gateway Session...' : 'Initiate Sandbox Payment Session'}
                    </motion.button>
                  </div>
                )}

                {paymentSession && createdBooking.payment_status !== 'VERIFIED' && (
                  <motion.div
                    initial={{ opacity: 0, y: 8 }}
                    animate={{ opacity: 1, y: 0 }}
                    className="p-5 rounded-xl border border-blue-200 dark:border-blue-900 bg-blue-50/40 dark:bg-blue-950/20 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 text-xs">
                      <span className="font-semibold text-blue-800 dark:text-blue-300">
                        {paymentSession.gateway_name} ({paymentSession.provider_mode} ·{' '}
                        <span className="font-num">{paymentSession.demo_key_label || 'DEMO_PAYMENT_SANDBOX_KEY'}</span>)
                      </span>
                      <span className="font-num font-semibold text-slate-700 dark:text-slate-300">
                        Ref: {paymentSession.transaction_ref}
                      </span>
                    </div>
                    <p className="text-sm text-slate-700 dark:text-slate-300">
                      Choose a sandbox gateway verification outcome below to test both verified ticket issuance and
                      failed-payment seat release:
                    </p>
                    <div className="flex flex-wrap gap-3">
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        disabled={submitting}
                        onClick={() => void handleVerifyPayment('VERIFIED')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg bg-emerald-700 hover:bg-emerald-800 text-white text-sm font-semibold cursor-pointer"
                      >
                        <ShieldCheck className="w-4 h-4" />
                        Confirm Verified Payment
                      </motion.button>
                      <motion.button
                        type="button"
                        whileTap={{ scale: 0.97 }}
                        disabled={submitting}
                        onClick={() => void handleVerifyPayment('FAILED')}
                        className="inline-flex items-center gap-2 px-5 py-2.5 rounded-lg border border-red-300 dark:border-red-800 text-red-700 dark:text-red-400 hover:bg-red-50 dark:hover:bg-red-950/40 text-sm font-semibold cursor-pointer"
                      >
                        <XCircle className="w-4 h-4" />
                        Simulate Failed Payment
                      </motion.button>
                    </div>
                  </motion.div>
                )}

                {paymentVerdict && (
                  <motion.div
                    initial={{ opacity: 0, scale: 0.98 }}
                    animate={{ opacity: 1, scale: 1 }}
                    className={`p-5 rounded-xl border flex flex-col sm:flex-row sm:items-center justify-between gap-4 ${
                      paymentVerdict.verified
                        ? 'bg-emerald-50 dark:bg-emerald-950/30 border-emerald-200 dark:border-emerald-900'
                        : 'bg-red-50 dark:bg-red-950/30 border-red-200 dark:border-red-900'
                    }`}
                  >
                    <div className="flex items-start gap-3">
                      {paymentVerdict.verified ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-700 dark:text-emerald-400 shrink-0 mt-0.5" />
                      ) : (
                        <XCircle className="w-5 h-5 text-red-700 dark:text-red-400 shrink-0 mt-0.5" />
                      )}
                      <div>
                        <p className="text-sm font-bold text-slate-900 dark:text-white">
                          {paymentVerdict.verified
                            ? `Confirmed (${createdBooking.booking_status})`
                            : 'Payment Declined — Seats Released'}
                        </p>
                        <p className="text-xs text-slate-700 dark:text-slate-300 mt-1">{paymentVerdict.message}</p>
                        {createdBooking.provider_booking_ref && (
                          <p className="text-xs font-num font-medium text-slate-600 dark:text-slate-400 mt-1">
                            Provider Ref: {createdBooking.provider_booking_ref}
                          </p>
                        )}
                      </div>
                    </div>

                    {paymentVerdict.verified && (
                      <div className="flex flex-wrap gap-2 shrink-0">
                        <button
                          type="button"
                          onClick={() =>
                            void api
                              .downloadTicketPdf(createdBooking.id, createdBooking.booking_reference)
                              .catch((e) => onNotify('error', e.message))
                          }
                          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-slate-900 dark:bg-white text-white dark:text-slate-900 text-xs font-semibold cursor-pointer"
                        >
                          <Download className="w-4 h-4" />
                          Download PDF Ticket
                        </button>
                        <button
                          type="button"
                          onClick={() => onNavigate('my-bookings')}
                          className="px-4 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold text-slate-800 dark:text-slate-200 cursor-pointer"
                        >
                          View My Bookings
                        </button>
                      </div>
                    )}
                  </motion.div>
                )}
              </motion.div>
            )}
          </div>

          {/* Right 4 cols: Animated Live Fare Breakdown Card */}
          <aside className="lg:col-span-4 bg-white dark:bg-slate-900 rounded-xl border border-slate-200 dark:border-slate-800 p-6 lg:sticky lg:top-20 shadow-sm">
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">Fare Breakdown</h3>
              <span className="text-xs font-num font-semibold text-blue-700 dark:text-blue-400">
                {selectedSchedule.origin_code} → {selectedSchedule.destination_code}
              </span>
            </div>

            <div className="mt-4 space-y-3 text-sm">
              <div className="flex justify-between text-slate-600 dark:text-slate-400">
                <span>Travel Date</span>
                <span className="font-num font-semibold text-slate-900 dark:text-white">
                  {selectedSchedule.journey_date}
                </span>
              </div>

              {mode === 'bus' ? (
                <div>
                  <div className="flex justify-between text-slate-600 dark:text-slate-400 mb-2">
                    <span>Selected Seats ({selectedSeats.length})</span>
                    <span className="font-num font-semibold text-blue-700 dark:text-blue-400">
                      {selectedSeats.length > 0 ? selectedSeats.map((s) => s.seat_number).join(', ') : 'None yet'}
                    </span>
                  </div>

                  {/* Animated Selected Seat Mini Table */}
                  <AnimatePresence initial={false}>
                    {selectedSeats.length > 0 && (
                      <motion.div
                        initial={{ opacity: 0, height: 0 }}
                        animate={{ opacity: 1, height: 'auto' }}
                        exit={{ opacity: 0, height: 0 }}
                        className="overflow-hidden rounded-lg border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-950/70"
                      >
                        <table className="w-full text-xs">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800 text-[11px] text-slate-500">
                              <th className="py-1.5 px-2.5 text-left font-medium">Seat</th>
                              <th className="py-1.5 px-2.5 text-left font-medium">Deck</th>
                              <th className="py-1.5 px-2.5 text-right font-medium">Fare</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200/70 dark:divide-slate-800">
                            {selectedSeats.map((s) => (
                              <tr key={s.id}>
                                <td className="py-1.5 px-2.5 font-num font-bold text-slate-900 dark:text-white">
                                  {s.seat_number}
                                </td>
                                <td className="py-1.5 px-2.5 capitalize text-slate-600 dark:text-slate-400">
                                  {s.deck}
                                </td>
                                <td className="py-1.5 px-2.5 text-right font-num font-semibold text-slate-900 dark:text-white">
                                  ₹{s.fare.toLocaleString('en-IN')}
                                </td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </motion.div>
                    )}
                  </AnimatePresence>
                </div>
              ) : (
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Class &amp; Travelers</span>
                  <span className="font-num font-semibold text-slate-900 dark:text-white">
                    {selectedClassCode} × {passengerList.length}
                  </span>
                </div>
              )}

              <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2">
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Base Fare</span>
                  <span className="font-num font-semibold text-slate-900 dark:text-white">
                    ₹{(createdBooking ? createdBooking.subtotal_fare : farePreview.subtotal).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="flex justify-between text-slate-600 dark:text-slate-400">
                  <span>Taxes &amp; Service Fee</span>
                  <span className="font-num font-semibold text-slate-900 dark:text-white">
                    ₹{(createdBooking ? createdBooking.taxes_and_fees : farePreview.taxes).toLocaleString('en-IN')}
                  </span>
                </div>
                <div className="pt-3 border-t border-slate-200 dark:border-slate-800 flex justify-between items-baseline">
                  <span className="font-display font-bold text-slate-900 dark:text-white">Total Payable</span>
                  <motion.span
                    key={createdBooking ? createdBooking.total_fare : farePreview.total}
                    initial={{ scale: 0.94, opacity: 0.7 }}
                    animate={{ scale: 1, opacity: 1 }}
                    transition={{ duration: 0.16 }}
                    className="text-2xl font-num font-extrabold text-blue-700 dark:text-blue-400"
                  >
                    ₹{(createdBooking ? createdBooking.total_fare : farePreview.total).toLocaleString('en-IN')}
                  </motion.span>
                </div>
              </div>
            </div>

            <p className="mt-5 text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
              15% standard cancellation fee applies on verified bookings (85% sandbox refund); unpaid holds release
              immediately at zero fee.
            </p>
          </aside>
        </motion.div>
      )}
    </div>
  );
};
