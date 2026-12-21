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
  PauseCircle,
  Plus,
  FlaskConical
} from 'lucide-react';
import { api } from '../api';
import { AddResourceModal, AddTestTypeModal } from './AdminManageModals';

export default function StationsConsole({ queueData, user, onRefresh, onToast }) {
  const [filterType, setFilterType] = useState('ALL');
  const [showAddResource, setShowAddResource] = useState(false);
  const [showAddTest, setShowAddTest] = useState(false);
  const resources = queueData?.resources || [];
  const steps = queueData?.steps || [];
  const isAdmin = user?.role === 'ADMIN';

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
          <h2 className="text-lg font-bold text-slate-900">
            Doctors &amp; Diagnostic Stations ({resources.length} Resources)
          </h2>
          <p className="text-xs text-slate-500">
            Toggle Offline to trigger automatic backup rerouting across active stations
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {isAdmin && (
            <>
              <button
                onClick={() => setShowAddResource(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white text-xs font-bold shadow-sm transition"
              >
                <Plus className="w-3.5 h-3.5" />
                Add Doctor / Station
              </button>
              <button
                onClick={() => setShowAddTest(true)}
                className="inline-flex items-center gap-1.5 px-3.5 py-1.5 rounded-xl bg-indigo-50 hover:bg-indigo-100 border border-indigo-200 text-indigo-700 text-xs font-bold transition"
              >
                <FlaskConical className="w-3.5 h-3.5" />
                Add Test Type
              </button>
            </>
          )}

          {['ALL', 'STATION', 'DOCTOR'].map((t) => (
            <button
              key={t}
              onClick={() => setFilterType(t)}
              className={`px-3.5 py-1.5 rounded-xl text-xs font-bold border transition ${
                filterType === t
                  ? 'bg-cyan-50 border-cyan-300 text-cyan-700'
                  : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
              }`}
            >
              {t === 'ALL'
                ? `All (${resources.length})`
                : t === 'STATION'
                ? `Stations (${resources.filter((r) => r.type === 'STATION').length})`
                : `Doctors (${resources.filter((r) => r.type === 'DOCTOR').length})`}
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
              ? 'bg-emerald-50 text-emerald-700 border-emerald-200'
              : res.status === 'DELAYED'
              ? 'bg-amber-50 text-amber-700 border-amber-200'
              : 'bg-rose-50 text-rose-700 border-rose-200';

          return (
            <div
              key={res.id}
              className={`p-5 rounded-3xl border transition flex flex-col justify-between gap-4 shadow-sm ${
                res.status === 'OFFLINE'
                  ? 'bg-rose-50/30 border-rose-200'
                  : 'bg-white border-slate-200 hover:border-slate-300'
              }`}
            >
              <div>
                <div className="flex items-start justify-between gap-2">
                  <div className="flex items-center gap-2.5">
                    <div
                      className={`w-9 h-9 rounded-xl flex items-center justify-center border ${
                        res.type === 'DOCTOR'
                          ? 'bg-violet-50 border-violet-200 text-violet-700'
                          : 'bg-cyan-50 border-cyan-200 text-cyan-700'
                      }`}
                    >
                      {res.type === 'DOCTOR' ? (
                        <Stethoscope className="w-4 h-4" />
                      ) : (
                        <Cpu className="w-4 h-4" />
                      )}
                    </div>
                    <div>
                      <h3 className="text-sm font-bold text-slate-900">{res.name}</h3>
                      <p className="text-[11px] text-slate-500">
                        {res.specialty_or_category} · {res.room_number}
                      </p>
                    </div>
                  </div>
                  <span className={`px-2 py-0.5 rounded-md border text-[10px] font-bold whitespace-nowrap ${statusStyle}`}>
                    {res.status}
                    {res.status === 'DELAYED' ? ` +${res.delay_minutes}m` : ''}
                  </span>
                </div>

                {/* Active Patient */}
                <div className="mt-4 p-3 rounded-2xl bg-slate-50 border border-slate-200">
                  {active ? (
                    <div className="flex items-center justify-between gap-2">
                      <div>
                        <p className="text-[10px] font-bold uppercase text-cyan-700">
                          {active.status === 'CALLED' ? 'Calling Now' : 'In Progress'}
                        </p>
                        <p className="text-xs font-bold text-slate-900 mt-0.5">
                          {active.token_code} · {active.patient_name}
                        </p>
                        <p className="text-[11px] text-slate-500">{active.test_name}</p>
                      </div>
                      <div className="flex items-center gap-1">
                        {active.status === 'CALLED' ? (
                          <>
                            <button
                              onClick={() => runAction(() => api.startStep(active.id), 'Started')}
                              className="p-1.5 rounded-lg bg-emerald-100 text-emerald-700 hover:bg-emerald-200"
                              title="Start"
                            >
                              <Play className="w-3.5 h-3.5" />
                            </button>
                            <button
                              onClick={() => runAction(() => api.holdStep(active.id), 'Placed on Hold')}
                              className="p-1.5 rounded-lg bg-rose-100 text-rose-700 hover:bg-rose-200"
                              title="No-Show Hold"
                            >
                              <PauseCircle className="w-3.5 h-3.5" />
                            </button>
                          </>
                        ) : (
                          <button
                            onClick={() => runAction(() => api.completeStep(active.id), 'Completed')}
                            className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-lg bg-emerald-100 text-emerald-800 hover:bg-emerald-200 text-xs font-bold"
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
                          className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-cyan-600 hover:bg-cyan-700 text-white text-xs font-bold transition shadow-sm"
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
                  <div className="flex items-center justify-between text-[11px] text-slate-500">
                    <span>Queued ({queued.length})</span>
                    {queued[0] && <span>Next ETA: ~{queued[0].eta_minutes}m</span>}
                  </div>
                  {queued.slice(0, 2).map((q) => (
                    <div
                      key={q.id}
                      className="flex items-center justify-between text-xs px-2.5 py-1.5 rounded-xl bg-slate-50 border border-slate-200/80"
                    >
                      <span className="font-semibold text-slate-800 truncate">
                        {q.token_code} · {q.patient_name}
                      </span>
                      <span className="text-[11px] font-bold text-cyan-700">Score {q.priority_score}</span>
                    </div>
                  ))}
                </div>
              </div>

              {/* Resource Controls */}
              <div className="pt-3 border-t border-slate-100 flex items-center justify-between gap-2">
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-rose-700 text-[11px] font-bold"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 hover:bg-emerald-100 border border-emerald-200 text-emerald-700 text-[11px] font-bold"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-amber-700 text-[11px] font-bold"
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
                    className="inline-flex items-center gap-1 px-2.5 py-1.5 rounded-xl bg-emerald-50 text-emerald-700 border border-emerald-200 text-[11px] font-bold"
                  >
                    Clear Delay
                  </button>
                )}
              </div>
            </div>
          );
        })}
      </div>

      {showAddResource && (
        <AddResourceModal
          onClose={() => setShowAddResource(false)}
          onSuccess={(res) => {
            setShowAddResource(false);
            onToast(res.message, 'success');
            onRefresh();
          }}
        />
      )}

      {showAddTest && (
        <AddTestTypeModal
          onClose={() => setShowAddTest(false)}
          onSuccess={(res) => {
            setShowAddTest(false);
            onToast(res.message, 'success');
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
