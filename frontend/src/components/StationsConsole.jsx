import React, { useState } from 'react';
import {
  Stethoscope,
  Cpu,
  PhoneCall,
  CheckCircle2,
  PowerOff,
  Power,
  Clock,
  Play,
  PauseCircle
} from 'lucide-react';
import { api } from '../api';

export default function StationsConsole({ queueData, onRefresh, onToast }) {
  const [filterType, setFilterType] = useState('ALL');
  const resources = queueData?.resources || [];
  const steps = queueData?.steps || [];

  const filtered =
    filterType === 'ALL' ? resources : resources.filter((r) => r.type === filterType);

  const runAction = async (fn, msg) => {
    try {
      const res = await fn();
      onToast(res.message || msg, 'success');
      onRefresh();
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  return (
    <div className="space-y-6">
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div>
          <h2 className="text-lg font-bold text-white">Doctors &amp; Diagnostic Stations (20 Resources)</h2>
          <p className="text-xs text-slate-400">
            8 Diagnostic Stations &amp; 12 Doctors · Toggle Offline to trigger automatic backup rerouting
          </p>
        </div>

        <div className="flex gap-2">
          {['ALL', 'STATION', 'DOCTOR'].map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                filterType === t
                  ? 'bg-cyan-500/20 border-cyan-500/40 text-cyan-300'
                  : 'bg-slate-900 border-slate-800 text-slate-400 hover:text-white'
              }`}
            >
              {t === 'ALL' ? 'All (20)' : t === 'STATION' ? 'Stations (8)' : 'Doctors (12)'}
            </button>
          ))}
        </div>
      </div>

      <div className="grid md:grid-cols-2 xl:grid-cols-3 gap-4">
        {filtered.map((res) => {
          const resSteps = steps.filter((s) => s.assigned_resource_id === res.id);
          const active = resSteps.find((s) => s.status === 'IN_PROGRESS' || s.status === 'CALLED');
          const queued = resSteps
            .filter((s) => s.status === 'QUEUED')
            .sort((a, b) => b.priority_score - a.priority_score);

          const statusStyle =
            res.status === 'ONLINE'
              ? 'bg-emerald-500/15 text-emerald-300 border-emerald-500/30'
              : res.status === 'DELAYED'
              ? 'bg-amber-500/15 text-amber-300 border-amber-500/30'
              : 'bg-rose-500/15 text-rose-300 border-rose-500/30';

          return (
            <div
              key={res.id}
              className={`p-5 rounded-3xl border transition flex flex-col justify-between gap-4 ${
                res.status === 'OFFLINE'
                  ? 'bg-slate-950/80 border-rose-500/30'
                  : 'bg-slate-900/80 border-slate-800/90 hover:border-slate-700'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                        res.type === 'DOCTOR'
                          ? 'bg-violet-500/15 border-violet-500/30 text-violet-300'
                          : 'bg-cyan-500/15 border-cyan-500/30 text-cyan-300'
                      }`}
                    >
                      {res.type === 'DOCTOR' ? (
                        <Stethoscope className="w-4 h-4" />
                      ) : (
                        <Cpu className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-white">{res.name}</h3>
                      <p className="text-[11px] text-slate-400">
                        {res.specialty_or_category} · {res.room_number}
                      </p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold ${statusStyle}`}>
                    {res.status}
                    {res.status === 'DELAYED' ? ` +${res.delay_minutes}m` : ''}
                  </span>
                </div>

                {/* Active Patient */}
                <div className="mt-4 p-3 rounded-2xl bg-slate-950/80 border border-slate-800/80">
                  {active ? (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-cyan-400">
                          {active.status === 'CALLED' ? 'Calling Now' : 'In Progress'}
                        </p>
                        <p className="text-xs font-bold text-white mt-0.5">
                          {active.token_code} · {active.patient_name}
                        </p>
                        <p className="text-[11px] text-slate-400">{active.test_name}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        {active.status === 'CALLED' ? (
                          <>
                            <button
                              onClick={() => runAction(() => api.startStep(active.id), 'Started')}
                              className="p-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30"
                              title="Start"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => runAction(() => api.holdStep(active.id), 'Placed on Hold')}
                              className="p-1.5 rounded-lg bg-rose-500/20 text-rose-300 hover:bg-rose-500/30"
                              title="No-Show Hold"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => runAction(() => api.completeStep(active.id), 'Completed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-500/20 text-emerald-300 hover:bg-emerald-500/30 text-xs font-bold"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                            Done
                          </button>
                        )}
                      </div>
                    </div>
                  ) : (
                    <div className="flex items-center justify-between">
                      <span className="text-xs text-slate-500">
                        {res.status === 'OFFLINE' ? 'Station Offline' : 'Room Idle'}
                      </span>
                      {queued.length > 0 && res.status !== 'OFFLINE' && (
                        <button
                          onClick={() => runAction(() => api.callNext(res.id), 'Called next patient')}
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-500 hover:bg-cyan-400 text-slate-950 text-xs font-bold transition"
                        >
                          <PhoneCall className="w-3.5 h-3.5" />
                          Call Next ({queued[0].token_code})
                        </button>
                      )}
                    </div>
                  )}
                </div>

                {/* Queued list preview */}
                <div className="mt-3 space-y-1.5">
                  <div className="flex items-center justify-between text-[11px] text-slate-400">
                    <span>Queued ({queued.length})</span>
                    {queued[0] && <span>Next ETA: ~{queued[0].eta_minutes}m</span>}
                  </div>
                  {queued.slice(0, 2).map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-xl bg-slate-950/50 border border-slate-800/60"
                    >
                      <span className="font-semibold text-slate-200 truncate">
                        {q.token_code} · {q.patient_name}
                      </span>
                      <span className="text-[11px] font-bold text-cyan-400">Score {q.priority_score}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Resource Controls */}
              <div className="pt-3 border-t border-slate-800/80 flex items-center justify-between gap-2">
                {res.status !== 'OFFLINE' ? (
                  <button
                    onClick={() =>
                      runAction(
                        () =>
                          api.updateResourceStatus(res.id, {
                            status: 'OFFLINE',
                            statusNote: 'Manual maintenance / fault'
                          }),
                        'Marked Offline & Rerouted'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-500/10 hover:bg-rose-500/20 border border-rose-500/30 text-rose-300 text-[11px] font-bold"
                  >
                    <PowerOff className="w-3.5 h-3.5" />
                    Go Offline (Reroute)
                  </button>
                ) : (
                  <button
                    onClick={() =>
                      runAction(
                        () => api.updateResourceStatus(res.id, { status: 'ONLINE' }),
                        'Back Online'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 hover:bg-emerald-500/25 border border-emerald-500/30 text-emerald-300 text-[11px] font-bold"
                  >
                    <Power className="w-3.5 h-3.5" />
                    Bring Online
                  </button>
                )}

                {res.status === 'ONLINE' && (
                  <button
                    onClick={() =>
                      runAction(
                        () =>
                          api.updateResourceStatus(res.id, {
                            status: 'DELAYED',
                            delayMinutes: 30,
                            statusNote: 'Delayed by 30 mins'
                          }),
                        'Marked +30m Delayed'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-500/10 hover:bg-amber-500/20 border border-amber-500/30 text-amber-300 text-[11px] font-bold"
                  >
                    <Clock className="w-3.5 h-3.5" />
                    +30m Delay
                  </button>
                )}

                {res.status === 'DELAYED' && (
                  <button
                    onClick={() =>
                      runAction(
                        () => api.updateResourceStatus(res.id, { status: 'ONLINE', delayMinutes: 0 }),
                        'Delay Cleared'
                      )
                    }
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-500/15 text-emerald-300 border border-emerald-500/30 text-[11px] font-bold"
                  >
                    Clear Delay
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}
