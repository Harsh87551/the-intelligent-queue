import React, { useState } from 'react';
import { Activity, ShieldCheck, ArrowRight, Sparkles, UserCheck, Search } from 'lucide-react';
import { api, setAuth } from '../api';

const DEMO_ACCOUNTS = [
  {
    label: 'Centre Manager',
    role: 'ADMIN',
    email: 'manager@iqcentre.com',
    desc: 'Full analytics, bottlenecks & overrides',
    accent: 'from-cyan-500/20 to-blue-500/10 border-cyan-500/30 text-cyan-300'
  },
  {
    label: 'Receptionist',
    role: 'RECEPTIONIST',
    email: 'reception@iqcentre.com',
    desc: 'Check-in, multi-test & live queue',
    accent: 'from-emerald-500/20 to-teal-500/10 border-emerald-500/30 text-emerald-300'
  },
  {
    label: 'Clinical Triage',
    role: 'CLINICAL_STAFF',
    email: 'triage@iqcentre.com',
    desc: 'Authorize urgent cases & triage',
    accent: 'from-rose-500/20 to-orange-500/10 border-rose-500/30 text-rose-300'
  },
  {
    label: 'Doctor Console',
    role: 'DOCTOR',
    email: 'doctor@iqcentre.com',
    desc: 'Room queue, call next & delays',
    accent: 'from-violet-500/20 to-purple-500/10 border-violet-500/30 text-violet-300'
  }
];

export default function LoginView({ onLoginSuccess, onOpenTracker }) {
  const [isRegister, setIsRegister] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('manager@iqcentre.com');
  const [password, setPassword] = useState('password123');
  const [role, setRole] = useState('RECEPTIONIST');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setLoading(true);
    try {
      const res = isRegister
        ? await api.register({ name, email, password, role })
        : await api.login(email, password);
      setAuth(res.token, res.user);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  const quickLogin = async (demoEmail) => {
    setError('');
    setLoading(true);
    try {
      const res = await api.login(demoEmail, 'password123');
      setAuth(res.token, res.user);
      onLoginSuccess(res.user);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] relative overflow-hidden flex items-center justify-center p-4 sm:p-8">
      {/* Ambient background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-cyan-500/10 blur-[120px]" />
        <div className="absolute -bottom-40 -right-40 w-[520px] h-[520px] rounded-full bg-indigo-500/10 blur-[120px]" />
      </div>

      <div className="relative z-10 w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center">
        {/* Left Hero Panel */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-500/10 border border-cyan-500/20 text-cyan-300 text-xs font-semibold tracking-wide">
            <Sparkles className="w-3.5 h-3.5" />
            DIAGNOSTIC OPERATIONS INTELLIGENCE
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/25">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-white">
                PulseQueue<span className="text-cyan-400">.ai</span>
              </h1>
            </div>
            <p className="text-slate-400 text-base leading-relaxed">
              Bringing fair, transparent, and predictable patient flow to diagnostic centres serving{' '}
              <span className="text-slate-200 font-semibold">500+ patients daily</span> across 12 doctors and 8 diagnostic stations.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/80">
              <p className="text-xs font-medium text-slate-400">Fairness Engine</p>
              <p className="text-sm font-semibold text-white mt-1">Anti-Starvation Aging</p>
            </div>
            <div className="p-4 rounded-2xl bg-slate-900/70 border border-slate-800/80">
              <p className="text-xs font-medium text-slate-400">Multi-Test Journeys</p>
              <p className="text-sm font-semibold text-white mt-1">Dependency DAG Routing</p>
            </div>
          </div>

          {/* Patient Self-Tracker CTA */}
          <div className="p-4 rounded-2xl bg-gradient-to-r from-slate-900/90 to-slate-900/50 border border-slate-800 flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-semibold text-white">Are you a patient?</p>
              <p className="text-xs text-slate-400">Track your live token, room & ETA without signing in.</p>
            </div>
            <button
              type="button"
              onClick={onOpenTracker}
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-slate-800 hover:bg-slate-700 text-cyan-300 text-xs font-semibold border border-slate-700 transition"
            >
              <Search className="w-3.5 h-3.5" />
              Track Token
            </button>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6 bg-slate-900/80 backdrop-blur-xl border border-slate-800/90 rounded-3xl p-6 sm:p-8 shadow-2xl">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-white">
                {isRegister ? 'Create Staff Account' : 'Staff Command Sign In'}
              </h2>
              <p className="text-xs text-slate-400 mt-1">
                Secured with JWT Bearer tokens &amp; bcrypt password hashing
              </p>
            </div>
            <ShieldCheck className="w-6 h-6 text-cyan-400" />
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Vikram Sethi"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-sm text-white placeholder-slate-500 focus:outline-none focus:border-cyan-500"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-300 mb-1.5">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
              />
            </div>

            {isRegister && (
              <div>
                <label className="block text-xs font-semibold text-slate-300 mb-1.5">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-950/80 border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
                >
                  <option value="RECEPTIONIST">Receptionist</option>
                  <option value="CLINICAL_STAFF">Clinical Triage Staff</option>
                  <option value="DOCTOR">Doctor</option>
                  <option value="ADMIN">Centre Manager (Admin)</option>
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-400 hover:to-blue-500 text-white font-semibold text-sm shadow-lg shadow-cyan-500/20 flex items-center justify-center gap-2 transition disabled:opacity-50"
            >
              {loading ? 'Authenticating...' : isRegister ? 'Create Account' : 'Sign In to Command Centre'}
              <ArrowRight className="w-4 h-4" />
            </button>
          </form>

          <div className="mt-4 text-center">
            <button
              type="button"
              onClick={() => {
                setIsRegister(!isRegister);
                setError('');
              }}
              className="text-xs text-slate-400 hover:text-cyan-300 transition"
            >
              {isRegister ? 'Already have an account? Sign in' : 'Need a new staff account? Register'}
            </button>
          </div>

          {!isRegister && (
            <div className="mt-6 pt-5 border-t border-slate-800/80">
              <p className="text-[11px] font-semibold uppercase tracking-wider text-slate-400 mb-3 flex items-center gap-1.5">
                <UserCheck className="w-3.5 h-3.5 text-cyan-400" />
                1-Click Demo Role Access (password123)
              </p>
              <div className="grid grid-cols-2 gap-2.5">
                {DEMO_ACCOUNTS.map((acc) => (
                  <button
                    key={acc.email}
                    type="button"
                    disabled={loading}
                    onClick={() => quickLogin(acc.email)}
                    className={`text-left p-2.5 rounded-xl bg-gradient-to-br border transition hover:scale-[1.01] ${acc.accent}`}
                  >
                    <p className="text-xs font-bold">{acc.label}</p>
                    <p className="text-[10px] text-slate-300/80 truncate mt-0.5">{acc.desc}</p>
                  </button>
                ))}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
