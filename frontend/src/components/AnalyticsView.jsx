import React, { useEffect, useState } from 'react';
import {
  BarChart3,
  CheckCircle2,
  Activity,
  ShieldAlert
} from 'lucide-react';
import { api } from '../api';

export default function AnalyticsView({ refreshTrigger }) {
  const [data, setData] = useState(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const load = () => {
      api
        .getAnalytics()
        .then(setData)
        .catch(console.error)
        .finally(() => setLoading(false));
    };
    load();
    const timer = setInterval(load, 5000);
    return () => clearInterval(timer);
  }, [refreshTrigger]);

  if (loading || !data) {
    return (
      <div className="p-12 text-center text-slate-500 text-sm">
        Loading bottleneck &amp; utilization intelligence...
      </div>
    );
  }

  const { summary, resourceMetrics, bottlenecks, idleResources, escalatedPatients, incidents } = data;
  const maxLoad = Math.max(60, ...resourceMetrics.map((r) => Number(r.load_mins || 0)));

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-slate-900">Centre Manager Analytics &amp; Bottlenecks</h2>
          <p className="text-xs text-slate-500">
            Real-time visibility into resource utilization, queue bottlenecks, and fairness escalations
          </p>
        </div>
      </div>

      {/* Executive KPIs */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Avg Wait Time</p>
          <p className="text-2xl font-extrabold text-cyan-600 mt-1">{summary.avg_wait_mins || 0}m</p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Active Visits</p>
          <p className="text-2xl font-extrabold text-slate-900 mt-1">{summary.active_visits}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Bottlenecks Detected</p>
          <p className="text-2xl font-extrabold text-rose-600 mt-1">{bottlenecks.length}</p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <p className="text-xs text-slate-500 font-medium">Idle Online Resources</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{idleResources.length}</p>
        </div>
      </div>

      <div className="grid lg:grid-cols-12 gap-6">
        {/* Resource Load & Utilization */}
        <div className="lg:col-span-7 bg-white border border-slate-200 rounded-3xl p-6 space-y-4 shadow-sm">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <BarChart3 className="w-4 h-4 text-cyan-600" />
              Resource Queue Load (Minutes)
            </h3>
            <span className="text-[11px] text-slate-500">Sorted by highest load</span>
          </div>

          <div className="space-y-3 max-h-[380px] overflow-y-auto pr-2">
            {resourceMetrics.map((r) => {
              const load = Number(r.load_mins || 0);
              const pct = Math.min(100, Math.round((load / maxLoad) * 100));
              const barColor =
                r.status === 'OFFLINE'
                  ? 'bg-rose-500'
                  : load >= 45
                  ? 'bg-amber-500'
                  : load > 0
                  ? 'bg-cyan-500'
                  : 'bg-slate-200';

              return (
                <div key={r.id} className="space-y-1">
                  <div className="flex items-center justify-between text-xs">
                    <span className="font-semibold text-slate-800">
                      {r.name}{' '}
                      <span className="text-slate-400 font-normal">({r.room_number})</span>
                    </span>
                    <span className="text-slate-700 font-bold">
                      {load}m · {r.queued_count} queued
                    </span>
                  </div>
                  <div className="w-full h-2 rounded-full bg-slate-100 overflow-hidden">
                    <div className={`h-full rounded-full ${barColor}`} style={{ width: `${pct}%` }} />
                  </div>
                </div>
              );
            })}
          </div>
        </div>

        {/* Bottlenecks, Fairness & Incident Audit Log */}
        <div className="lg:col-span-5 space-y-6">
          {/* Fairness Escalations */}
          <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <ShieldAlert className="w-4 h-4 text-amber-600" />
              Fairness Escalation Monitor (&gt;60m Wait)
            </h3>
            {escalatedPatients.length === 0 ? (
              <p className="text-xs text-emerald-700 flex items-center gap-1.5">
                <CheckCircle2 className="w-4 h-4" /> No patients currently waiting over 60 minutes.
              </p>
            ) : (
              <div className="space-y-2">
                {escalatedPatients.map((p) => (
                  <div
                    key={p.id}
                    className="p-3 rounded-xl bg-amber-50 border border-amber-200 flex items-center justify-between text-xs"
                  >
                    <div>
                      <p className="font-bold text-amber-900">
                        {p.token_code} · {p.full_name}
                      </p>
                      <p className="text-[11px] text-amber-700">{p.test_name}</p>
                    </div>
                    <span className="font-extrabold text-amber-800">{p.wait_minutes}m</span>
                  </div>
                ))}
              </div>
            )}
          </div>

          {/* Incident Timeline */}
          <div className="bg-white border border-slate-200 rounded-3xl p-5 space-y-3 shadow-sm">
            <h3 className="text-sm font-bold text-slate-900 flex items-center gap-2">
              <Activity className="w-4 h-4 text-cyan-600" />
              Live Operational Incident Log
            </h3>
            <div className="space-y-2.5 max-h-60 overflow-y-auto pr-1">
              {incidents.map((inc) => (
                <div
                  key={inc.id}
                  className="p-3 rounded-xl bg-slate-50 border border-slate-200 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between">
                    <span
                      className={`font-bold ${
                        inc.severity === 'CRITICAL'
                          ? 'text-rose-700'
                          : inc.severity === 'WARNING'
                          ? 'text-amber-700'
                          : 'text-cyan-700'
                      }`}
                    >
                      {inc.title}
                    </span>
                    <span className="text-[10px] text-slate-400">
                      {new Date(inc.created_at).toLocaleTimeString([], {
                        hour: '2-digit',
                        minute: '2-digit'
                      })}
                    </span>
                  </div>
                  <p className="text-[11px] text-slate-600">{inc.details}</p>
                </div>
              ))}
            </div>
          </div>
        </div>
      </div>
    </div>
  );
}
