import React, { useState, useEffect } from 'react';
import { Activity, ShieldCheck, ArrowRight, Sparkles, Search } from 'lucide-react';
import { api, setAuth } from '../api';

export default function LoginView({ onLoginSuccess, onOpenTracker }) {
  const [isRegister, setIsRegister] = useState(false);
  const [canRegisterAdmin, setCanRegisterAdmin] = useState(false);
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [role, setRole] = useState('RECEPTIONIST');
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  useEffect(() => {
    api
      .adminExists()
      .then((res) => {
        const allowAdmin = !res.adminExists;
        setCanRegisterAdmin(allowAdmin);
        if (allowAdmin) setRole('ADMIN');
      })
      .catch(() => setCanRegisterAdmin(false));
  }, [isRegister]);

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

  return (
    <div className="min-h-screen bg-slate-50 relative overflow-hidden flex items-center justify-center p-4 sm:p-8">
      {/* Ambient soft pastel background glows */}
      <div className="pointer-events-none fixed inset-0 overflow-hidden">
        <div className="absolute -top-40 -left-40 w-[520px] h-[520px] rounded-full bg-cyan-200/40 blur-[120px]" />
        <div className="absolute -bottom-40 -right-40 w-[520px] h-[520px] rounded-full bg-blue-200/40 blur-[120px]" />
      </div>

      <div className="relative z-10 w-full max-w-5xl grid lg:grid-cols-12 gap-8 items-center">
        {/* Left Hero Panel */}
        <div className="lg:col-span-6 space-y-6">
          <div className="inline-flex items-center gap-2 px-3 py-1.5 rounded-full bg-cyan-50 border border-cyan-200 text-cyan-700 text-xs font-bold tracking-wide">
            <Sparkles className="w-3.5 h-3.5" />
            DIAGNOSTIC OPERATIONS INTELLIGENCE
          </div>

          <div className="space-y-3">
            <div className="flex items-center gap-3">
              <div className="w-11 h-11 rounded-2xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-lg shadow-cyan-500/25">
                <Activity className="w-6 h-6 text-white" />
              </div>
              <h1 className="text-3xl sm:text-4xl font-extrabold tracking-tight text-slate-900">
                The Intelligent <span className="text-cyan-600">Queue</span>
              </h1>
            </div>
            <p className="text-slate-600 text-base leading-relaxed">
              Bringing fair, transparent, and predictable patient flow to diagnostic centres serving{' '}
              <span className="text-slate-900 font-bold">500+ patients daily</span> across 12 doctors and 8 diagnostic stations.
            </p>
          </div>

          <div className="grid grid-cols-2 gap-3 pt-2">
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Fairness Engine</p>
              <p className="text-sm font-bold text-slate-900 mt-1">Anti-Starvation Aging</p>
            </div>
            <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
              <p className="text-xs font-medium text-slate-500">Multi-Test Journeys</p>
              <p className="text-sm font-bold text-slate-900 mt-1">Dependency DAG Routing</p>
            </div>
          </div>

          {/* Patient Self-Tracker CTA */}
          <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm flex items-center justify-between gap-4">
            <div>
              <p className="text-sm font-bold text-slate-900">Are you a patient?</p>
              <p className="text-xs text-slate-500">Track your live token, room &amp; ETA without signing in.</p>
            </div>
            <button
              type="button"
              onClick={onOpenTracker}
              className="shrink-0 inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-cyan-50 hover:bg-cyan-100 text-cyan-700 text-xs font-bold border border-cyan-200 transition"
            >
              <Search className="w-3.5 h-3.5" />
              Track Token
            </button>
          </div>
        </div>

        {/* Right Auth Card */}
        <div className="lg:col-span-6 bg-white/95 backdrop-blur-xl border border-slate-200 rounded-3xl p-6 sm:p-8 shadow-xl shadow-slate-200/60">
          <div className="flex items-center justify-between mb-6">
            <div>
              <h2 className="text-xl font-bold text-slate-900">
                {isRegister ? 'Create Staff Account' : 'Staff Command Sign In'}
              </h2>
              <p className="text-xs text-slate-500 mt-1">
                Secured with JWT Bearer tokens &amp; bcrypt password hashing
              </p>
            </div>
            <ShieldCheck className="w-6 h-6 text-cyan-600" />
          </div>

          {error && (
            <div className="mb-4 p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <form onSubmit={handleSubmit} className="space-y-4">
            {isRegister && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Full Name</label>
                <input
                  type="text"
                  required
                  value={name}
                  onChange={(e) => setName(e.target.value)}
                  placeholder="Dr. Vikram Sethi"
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-500 focus:bg-white"
                />
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Work Email</label>
              <input
                type="email"
                required
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@iqcentre.com"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-500 focus:bg-white"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Password</label>
              <input
                type="password"
                required
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                placeholder="Enter your password"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 placeholder-slate-400 focus:outline-none focus:border-cyan-500 focus:bg-white"
              />
            </div>

            {isRegister && (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Role</label>
                <select
                  value={role}
                  onChange={(e) => setRole(e.target.value)}
                  className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-cyan-500 focus:bg-white"
                >
                  {canRegisterAdmin && <option value="ADMIN">Centre Manager (Admin)</option>}
                  <option value="RECEPTIONIST">Receptionist</option>
                  <option value="CLINICAL_STAFF">Clinical Triage Staff</option>
                  <option value="DOCTOR">Doctor</option>
                </select>
              </div>
            )}

            <button
              type="submit"
              disabled={loading}
              className="w-full py-3 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white font-semibold text-sm shadow-lg shadow-cyan-500/25 flex items-center justify-center gap-2 transition disabled:opacity-50"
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
              className="text-xs text-slate-500 hover:text-cyan-700 font-medium transition"
            >
              {isRegister ? 'Already have an account? Sign in' : 'Need a new staff account? Register'}
            </button>
          </div>
        </div>
      </div>
    </div>
  );
}
