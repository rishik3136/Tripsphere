import React, { useState } from 'react';
import { motion } from 'motion/react';
import { CheckCircle2, Clock, Mail, MailCheck, MapPin, ShieldCheck } from 'lucide-react';
import { api } from '../api/client';
import { TripSphereLogo } from './Navbar';
import type { AppView, TransportMode, User } from '../types';

interface ProfileViewProps {
  user: User | null;
  onUserUpdated: (user: User) => void;
  onNavigate: (view: AppView) => void;
  onNotify: (kind: 'success' | 'error', text: string) => void;
}

export const ProfileView: React.FC<ProfileViewProps> = ({
  user,
  onUserUpdated,
  onNavigate,
  onNotify,
}) => {
  const [fullName, setFullName] = useState(user?.full_name || '');
  const [mobile, setMobile] = useState(user?.mobile_number || '');
  const [dob, setDob] = useState(user?.profile?.date_of_birth || '');
  const [gender, setGender] = useState(user?.profile?.gender || '');
  const [city, setCity] = useState(user?.profile?.city || '');
  const [stateName, setStateName] = useState(user?.profile?.state || '');
  const [country] = useState(user?.profile?.country || 'India');
  const [preferredMode, setPreferredMode] = useState<TransportMode>(user?.profile?.preferred_mode || 'bus');
  const [emergencyContact, setEmergencyContact] = useState(user?.profile?.emergency_contact || '');
  const [saving, setSaving] = useState(false);

  if (!user) {
    return (
      <div className="max-w-xl mx-auto px-4 py-20 text-center">
        <TripSphereLogo className="h-14 w-auto" />
        <h1 className="mt-5 text-2xl font-display font-bold text-slate-900 dark:text-white">
          Sign in to edit your profile
        </h1>
        <button
          type="button"
          onClick={() => onNavigate('login')}
          className="mt-5 px-5 py-2.5 rounded-lg bg-[#0A2558] hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer"
        >
          Sign In
        </button>
      </div>
    );
  }

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    setSaving(true);
    try {
      const updated = await api.updateProfile({
        full_name: fullName,
        mobile_number: mobile,
        date_of_birth: dob,
        gender,
        city,
        state: stateName,
        country,
        preferred_mode: preferredMode,
        emergency_contact: emergencyContact,
      });
      onUserUpdated(updated);
      onNotify('success', 'Traveler profile saved to database.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Profile update failed.');
    } finally {
      setSaving(false);
    }
  };

  const handleVerifyEmail = async () => {
    setSaving(true);
    try {
      const updated = await api.verifyEmail();
      onUserUpdated(updated);
      onNotify('success', 'Email verified successfully.');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Verification failed.');
    } finally {
      setSaving(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="max-w-4xl mx-auto px-4 sm:px-6 lg:px-8 py-10 space-y-8"
    >
      {/* Branded Profile Banner */}
      <div className="rounded-2xl bg-gradient-to-br from-[#07193D] via-[#0A2558] to-[#12397D] text-white p-6 sm:p-7 flex flex-wrap items-center justify-between gap-4 shadow-lg shadow-blue-950/20">
        <div className="space-y-2">
          <div className="flex items-center gap-3">
            <TripSphereLogo className="h-9 w-auto" />
            <span className="text-xs font-semibold text-orange-300">Account Settings</span>
          </div>
          <h1 className="text-2xl sm:text-3xl font-display font-bold tracking-tight">{user.full_name}</h1>
          <p className="text-xs text-blue-100/85">
            {user.email} · Role: <span className="capitalize font-semibold">{user.role}</span> ·{' '}
            {user.is_email_verified ? 'Email Verified' : 'Email Pending Verification'}
          </p>
        </div>

        {!user.is_email_verified ? (
          <button
            type="button"
            disabled={saving}
            onClick={() => void handleVerifyEmail()}
            className="inline-flex items-center gap-2 px-4 py-2.5 rounded-lg bg-orange-500 hover:bg-orange-600 text-white text-xs font-semibold cursor-pointer transition-colors"
          >
            <MailCheck className="w-4 h-4" />
            Verify Email Address
          </button>
        ) : (
          <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-emerald-300">
            <CheckCircle2 className="w-4 h-4" />
            Email Verified
          </span>
        )}
      </div>

      <form
        onSubmit={handleSave}
        className="bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-5 shadow-xs"
      >
        <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Full Name</label>
            <input
              required
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Mobile Number</label>
            <input
              required
              value={mobile}
              onChange={(e) => setMobile(e.target.value)}
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-num font-medium text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Date of Birth</label>
            <input
              type="date"
              value={dob}
              onChange={(e) => setDob(e.target.value)}
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-num text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Gender</label>
            <select
              value={gender}
              onChange={(e) => setGender(e.target.value)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              <option value="">Prefer not to say</option>
              <option value="Male">Male</option>
              <option value="Female">Female</option>
              <option value="Non-binary">Non-binary</option>
              <option value="Other">Other</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">City</label>
            <input
              value={city}
              onChange={(e) => setCity(e.target.value)}
              placeholder="Hyderabad"
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">State</label>
            <input
              value={stateName}
              onChange={(e) => setStateName(e.target.value)}
              placeholder="Telangana"
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Preferred Travel Mode
            </label>
            <select
              value={preferredMode}
              onChange={(e) => setPreferredMode(e.target.value as TransportMode)}
              className="w-full h-10 px-3 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            >
              <option value="bus">Bus</option>
              <option value="train">Train</option>
              <option value="flight">Flight</option>
            </select>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">
              Emergency Contact
            </label>
            <input
              value={emergencyContact}
              onChange={(e) => setEmergencyContact(e.target.value)}
              placeholder="+91 9000000000"
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm font-num text-slate-900 dark:text-white"
            />
          </div>
        </div>

        <button
          type="submit"
          disabled={saving}
          className="px-6 py-2.5 rounded-lg bg-[#0A2558] hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer transition-colors"
        >
          {saving ? 'Saving...' : 'Save Profile Changes'}
        </button>
      </form>
    </motion.div>
  );
};

export const AboutPage: React.FC<{ onNavigate: (view: AppView) => void }> = ({ onNavigate }) => (
  <motion.div
    initial={{ opacity: 0, y: 10 }}
    animate={{ opacity: 1, y: 0 }}
    transition={{ duration: 0.24 }}
    className="max-w-6xl mx-auto px-4 sm:px-6 lg:px-8 py-12 space-y-10"
  >
    {/* Branded Editorial Hero Card */}
    <div className="rounded-2xl bg-gradient-to-br from-[#07193D] via-[#0A2558] to-[#12397D] text-white p-8 sm:p-10 shadow-xl shadow-blue-950/20 grid grid-cols-1 lg:grid-cols-12 gap-8 items-center">
      <div className="lg:col-span-8 space-y-3">
        <p className="text-xs font-semibold text-orange-300">About TripSphere</p>
        <h1 className="text-3xl sm:text-4xl font-display font-bold tracking-tight balance-headline">
          Unified multi-mode travel architecture built on Python, SQL, and transparent integrations.
        </h1>
        <p className="text-sm sm:text-base text-blue-100/90 leading-relaxed max-w-2xl">
          TripSphere brings intercity bus seat reservations, railway schedules, and domestic flight fare comparisons into
          a single full-stack web application—engineered with strict role separation, atomic seat-locking transactions,
          and honest DEMO vs. LIVE provider boundaries.
        </p>
      </div>
      <div className="lg:col-span-4 flex lg:justify-end">
        <TripSphereLogo className="h-24 sm:h-28 w-auto" />
      </div>
    </div>

    <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
      {[
        {
          index: '01',
          kicker: 'Backend & Data',
          title: 'Python REST & 20-Table SQL',
          desc: 'FastAPI-compatible Python routers, normalized MySQL/SQLite schema, scrypt password hashing, HS256 JWT tokens, and server-side PDF e-ticket rendering.',
        },
        {
          index: '02',
          kicker: 'API Isolation',
          title: '6 Independent Provider Modules',
          desc: 'AbhiBus partner bridge, authorized Rail API, Flight GDS adapter, Maps corridor estimator, transactional email, and HMAC-verified Payment Sandbox.',
        },
        {
          index: '03',
          kicker: 'Security First',
          title: 'Zero Raw Payment Storage',
          desc: 'Never collects UPI PINs, OTPs, banking passwords, or raw card numbers. Bookings only transition to confirmed after verified gateway confirmation.',
        },
      ].map((card, idx) => (
        <motion.div
          key={card.index}
          initial={{ opacity: 0, y: 12 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ duration: 0.22, delay: idx * 0.05 }}
          whileHover={{ y: -3 }}
          className="p-6 rounded-xl bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-800 shadow-xs hover:border-blue-500/60 transition-all"
        >
          <div className="flex items-center justify-between">
            <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">{card.kicker}</span>
            <span className="font-num text-xl font-extrabold text-slate-300 dark:text-slate-700">{card.index}</span>
          </div>
          <h2 className="mt-2.5 text-lg font-display font-bold text-slate-900 dark:text-white">{card.title}</h2>
          <p className="mt-2 text-sm text-slate-600 dark:text-slate-400 leading-relaxed">{card.desc}</p>
        </motion.div>
      ))}
    </div>

    <div className="flex flex-wrap gap-3">
      <button
        type="button"
        onClick={() => onNavigate('bus')}
        className="px-5 py-2.5 rounded-lg bg-[#0A2558] hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer transition-colors"
      >
        Explore Live Demo Schedules
      </button>
      <button
        type="button"
        onClick={() => onNavigate('contact')}
        className="px-5 py-2.5 rounded-lg border border-slate-300 dark:border-slate-700 text-sm font-semibold text-slate-800 dark:text-slate-200 hover:bg-slate-100 dark:hover:bg-slate-800 cursor-pointer transition-colors"
      >
        Contact Travel Desk
      </button>
    </div>
  </motion.div>
);

export const ContactPage: React.FC<{ onNotify: (kind: 'success' | 'error', text: string) => void }> = ({
  onNotify,
}) => {
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('Booking Support');
  const [message, setMessage] = useState('');
  const [sending, setSending] = useState(false);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setSending(true);
    try {
      const res = await api.sendContactMessage({ name, email, subject, message });
      onNotify('success', res.message);
      setName('');
      setEmail('');
      setMessage('');
    } catch (err) {
      onNotify('error', err instanceof Error ? err.message : 'Unable to send support message.');
    } finally {
      setSending(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 10 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.24 }}
      className="max-w-5xl mx-auto px-4 sm:px-6 lg:px-8 py-12"
    >
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-8 items-start">
        {/* Left Support Brand Panel */}
        <div className="lg:col-span-5 rounded-2xl bg-gradient-to-br from-[#07193D] via-[#0A2558] to-[#12397D] text-white p-7 space-y-6 shadow-lg shadow-blue-950/20">
          <TripSphereLogo className="h-12 w-auto" />
          <div>
            <p className="text-xs font-semibold text-orange-300">Contact &amp; Support</p>
            <h1 className="mt-1 text-2xl sm:text-3xl font-display font-bold tracking-tight">
              TripSphere Travel Operations Desk
            </h1>
            <p className="mt-2 text-sm text-blue-100/85 leading-relaxed">
              Submit booking, refund, or partner API integration inquiries directly to the Python backend audit queue.
            </p>
          </div>

          <div className="space-y-3.5 pt-4 border-t border-white/15 text-xs text-blue-100">
            <div className="flex items-center gap-2.5">
              <Mail className="w-4 h-4 text-orange-300 shrink-0" />
              <span>support@tripsphere.travel</span>
            </div>
            <div className="flex items-center gap-2.5">
              <Clock className="w-4 h-4 text-orange-300 shrink-0" />
              <span>Daily · 06:00 – 23:30 IST</span>
            </div>
            <div className="flex items-center gap-2.5">
              <MapPin className="w-4 h-4 text-orange-300 shrink-0" />
              <span>Hyderabad &amp; Bengaluru, India</span>
            </div>
            <div className="flex items-center gap-2.5">
              <ShieldCheck className="w-4 h-4 text-orange-300 shrink-0" />
              <span>Logged directly into TripSphere SQL audit trail</span>
            </div>
          </div>
        </div>

        {/* Right Form */}
        <form
          onSubmit={handleSubmit}
          className="lg:col-span-7 bg-white dark:bg-slate-900 rounded-2xl border border-slate-200 dark:border-slate-800 p-6 sm:p-8 space-y-4 shadow-xs"
        >
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Your Name</label>
              <input
                required
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Full name"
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
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@example.com"
                className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
              />
            </div>
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Subject</label>
            <input
              required
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              className="w-full h-10 px-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <div>
            <label className="block text-xs font-medium text-slate-600 dark:text-slate-400 mb-1.5">Message</label>
            <textarea
              required
              rows={4}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Share your booking reference, refund question, or technical inquiry..."
              className="w-full p-3.5 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-950 text-sm text-slate-900 dark:text-white"
            />
          </div>
          <button
            type="submit"
            disabled={sending}
            className="px-6 py-2.5 rounded-lg bg-[#0A2558] hover:bg-blue-800 text-white text-sm font-semibold cursor-pointer transition-colors"
          >
            {sending ? 'Submitting...' : 'Submit Inquiry'}
          </button>
        </form>
      </div>
    </motion.div>
  );
};
