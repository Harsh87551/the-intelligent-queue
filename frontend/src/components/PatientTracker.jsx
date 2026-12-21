import React, { useState, useEffect } from 'react';
import {
  Search,
  Clock,
  CheckCircle2,
  Lock,
  AlertTriangle,
  MapPin,
  ArrowLeft,
  Activity,
  RefreshCw
} from 'lucide-react';
import { api } from '../api';

const SAMPLE_TOKENS = ['TK-104', 'TK-101', 'TK-102', 'TK-105', 'TK-107'];

export default function PatientTracker({ onBack }) {
  const [tokenInput, setTokenInput] = useState('TK-104');
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const fetchToken = async (code) => {
    if (!code.trim()) return;
    setLoading(true);
    setError('');
    try {
      const res = await api.trackToken(code.trim());
      setData(res);
    } catch (err) {
      setError(err.message);
      setData(null);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchToken('TK-104');
  }, []);

  const statusBadge = (status) => {
    switch (status) {
      case 'COMPLETED':
        return 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30';
      case 'IN_PROGRESS':
      case 'CALLED':
        return 'bg-cyan-500/15 text-cyan-300 border-cyan-500/30 animate-pulse';
      case 'QUEUED':
        return 'bg-amber-500/15 text-amber-300 border-amber-500/30';
      case 'BLOCKED':
        return 'bg-slate-800 text-slate-400 border-slate-700';
      case 'HOLD':
        return 'bg-rose-500/15 text-rose-300 border-rose-500/30';
      default:
        return 'bg-slate-800 text-slate-300 border-slate-700';
    }
  };

  return (
    <div className="min-h-screen bg-[#070B14] text-slate-100 p-4 sm:p-8">
      <div className="max-w-3xl mx-auto space-y-6">
        <div className="flex items-center justify-between">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-xl bg-gradient-to-br from-cyan-400 to-blue-600 flex items-center justify-center">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div>
              <h1 className="text-xl font-bold text-white">Live Patient Journey Tracker</h1>
              <p className="text-xs text-slate-400">Transparent queue position, room &amp; multi-test status</p>
            </div>
          </div>
          {onBack && (
            <button
              onClick={onBack}
              className="inline-flex items-center gap-1.5 px-3.5 py-2 rounded-xl bg-slate-900 border border-slate-800 hover:border-slate-700 text-xs font-semibold text-slate-300"
            >
              <ArrowLeft className="w-3.5 h-3.5" />
              Back
            </button>
          )}
        </div>

        {/* Search bar */}
        <form
          onSubmit={(e) => {
            e.preventDefault();
            fetchToken(tokenInput);
          }}
          className="bg-slate-900/80 border border-slate-800 rounded-2xl p-4 space-y-3"
        >
          <div className="flex gap-2">
            <div className="relative flex-1">
              <Search className="w-4 h-4 text-slate-400 absolute left-3.5 top-1/2 -translate-y-1/2" />
              <input
                type="text"
                value={tokenInput}
                onChange={(e) => setTokenInput(e.target.value.toUpperCase())}
                placeholder="Enter Token Code (e.g., TK-104)"
                className="w-full pl-10 pr-4 py-2.5 rounded-xl bg-slate-950 border border-slate-800 text-sm text-white focus:outline-none focus:border-cyan-500"
              />
            </div>
            <button
              type="submit"
              disabled={loading}
              className="px-5 py-2.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 font-bold text-sm transition"
            >
              {loading ? 'Checking...' : 'Track'}
            </button>
          </div>
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <span className="text-slate-500">Try sample tokens:</span>
            {SAMPLE_TOKENS.map((t) => (
              <button
                key={t}
                type="button"
                onClick={() => {
                  setTokenInput(t);
                  fetchToken(t);
                }}
                className={`px-2.5 py-1 rounded-lg border text-xs font-semibold transition ${
                  tokenInput === t
                    ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                    : 'bg-slate-950 border-slate-800 text-slate-400 hover:text-white'
                }`}
              >
                {t}
              </button>
            ))}
          </div>
        </form>

        {error && (
          <div className="p-4 rounded-2xl bg-rose-500/10 border border-rose-500/30 text-rose-300 text-sm">
            {error}
          </div>
        )}

        {data && (
          <div className="bg-slate-900/80 border border-slate-800 rounded-3xl p-6 space-y-6">
            <div className="flex flex-wrap items-start justify-between gap-4 pb-5 border-b border-slate-800">
              <div>
                <div className="flex items-center gap-2.5">
                  <span className="px-3 py-1 rounded-lg bg-cyan-500/15 border border-cyan-500/30 text-cyan-300 font-extrabold text-sm">
                    {data.visit.token_code}
                  </span>
                  {data.visit.urgency_level === 'URGENT' && (
                    <span className="px-2.5 py-1 rounded-lg bg-rose-500/20 border border-rose-500/40 text-rose-300 text-xs font-bold">
                      URGENT PRIORITY
                    </span>
                  )}
                  <span className="px-2.5 py-1 rounded-lg bg-slate-800 text-slate-300 text-xs font-medium">
                    {data.visit.arrival_status.replace('_', ' ')}
                  </span>
                </div>
                <h2 className="text-xl font-bold text-white mt-2">{data.visit.full_name}</h2>
                <p className="text-xs text-slate-400 mt-0.5">
                  MRN: {data.visit.mrn} · Checked in at{' '}
                  {new Date(data.visit.checked_in_at).toLocaleTimeString([], {
                    hour: '2-digit',
                    minute: '2-digit'
                  })}
                </p>
              </div>

              <button
                onClick={() => fetchToken(data.visit.token_code)}
                className="inline-flex items-center gap-1.5 px-3 py-2 rounded-xl bg-slate-800 hover:bg-slate-700 text-xs font-semibold text-slate-200"
              >
                <RefreshCw className="w-3.5 h-3.5" />
                Refresh ETA
              </button>
            </div>

            {/* Steps timeline */}
            <div className="space-y-4">
              {data.steps.map((step, idx) => (
                <div
                  key={step.id}
                  className="p-4 rounded-2xl bg-slate-950/70 border border-slate-800/90 flex flex-col sm:flex-row sm:items-center justify-between gap-4"
                >
                  <div className="flex items-start gap-3.5">
                    <div className="w-8 h-8 rounded-full bg-slate-900 border border-slate-700 flex items-center justify-center text-xs font-bold text-slate-300 shrink-0 mt-0.5">
                      {step.status === 'COMPLETED' ? (
                        <CheckCircle2 className="w-4 h-4 text-emerald-400" />
                      ) : step.status === 'BLOCKED' ? (
                        <Lock className="w-4 h-4 text-slate-500" />
                      ) : (
                        idx + 1
                      )}
                    </div>
                    <div>
                      <div className="flex flex-wrap items-center gap-2">
                        <h3 className="text-sm font-bold text-white">{step.test_name}</h3>
                        <span
                          className={`px-2 py-0.5 rounded-md border text-[11px] font-bold ${statusBadge(
                            step.status
                          )}`}
                        >
                          {step.status}
                        </span>
                      </div>

                      {step.resource_name ? (
                        <p className="text-xs text-slate-300 mt-1 flex items-center gap-1.5">
                          <MapPin className="w-3.5 h-3.5 text-cyan-400" />
                          {step.resource_name} · <span className="text-cyan-300 font-semibold">{step.room_number}</span>
                          {step.delay_minutes > 0 && (
                            <span className="text-amber-300 ml-1">(+{step.delay_minutes}m delay)</span>
                          )}
                        </p>
                      ) : (
                        <p className="text-xs text-slate-500 mt-1">
                          {step.status === 'BLOCKED'
                            ? 'Automatically unlocks & assigns room once prerequisite tests finish.'
                            : 'Assigning station...'}
                        </p>
                      )}

                      {step.priority_reason && (
                        <p className="text-[11px] text-slate-400 mt-1.5">{step.priority_reason}</p>
                      )}
                    </div>
                  </div>

                  {step.status === 'QUEUED' && (
                    <div className="sm:text-right shrink-0 bg-slate-900/90 px-4 py-2.5 rounded-xl border border-slate-800">
                      <p className="text-[11px] text-slate-400">Queue Pos #{step.queue_position || 1}</p>
                      <p className="text-lg font-extrabold text-cyan-300 flex items-center sm:justify-end gap-1">
                        <Clock className="w-4 h-4" />
                        ~{step.eta_minutes ?? 10} min
                      </p>
                    </div>
                  )}

                  {step.status === 'HOLD' && (
                    <div className="sm:text-right shrink-0 bg-rose-500/10 px-3.5 py-2 rounded-xl border border-rose-500/30 flex items-center gap-2 text-rose-300 text-xs font-semibold">
                      <AlertTriangle className="w-4 h-4" />
                      Missed Call — Report to Desk
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>
        )}
      </div>
    </div>
  );
}
