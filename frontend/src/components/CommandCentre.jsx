import React, { useState } from 'react';
import {
  UserPlus,
  Zap,
  Clock,
  CheckCircle2,
  Play,
  PauseCircle,
  RotateCcw,
  ShieldAlert,
  Lock,
  Flame,
  Wrench,
  UserX
} from 'lucide-react';
import { api } from '../api';
import CheckInModal from './CheckInModal';

export default function CommandCentre({ queueData, testTypes, user, onRefresh, onToast }) {
  const [showCheckIn, setShowCheckIn] = useState(false);
  const [filterStatus, setFilterStatus] = useState('ALL');
  const [simBusy, setSimBusy] = useState(false);

  const steps = queueData?.steps || [];
  const filteredSteps =
    filterStatus === 'ALL' ? steps : steps.filter((s) => s.status === filterStatus);

  const queuedCount = steps.filter((s) => s.status === 'QUEUED').length;
  const activeCount = steps.filter((s) => ['IN_PROGRESS', 'CALLED'].includes(s.status)).length;
  const escalatedCount = steps.filter((s) => s.is_escalated).length;
  const blockedCount = steps.filter((s) => s.status === 'BLOCKED').length;

  const runAction = async (fn, successMsg) => {
    try {
      const res = await fn();
      onToast(res.message || successMsg, 'success');
      onRefresh();
    } catch (err) {
      onToast(err.message, 'error');
    }
  };

  const runSim = async (fn) => {
    setSimBusy(true);
    try {
      const res = await fn();
      onToast(res.message, 'success');
      onRefresh();
    } catch (err) {
      onToast(err.message, 'error');
    } finally {
      setSimBusy(false);
    }
  };

  const statusPill = (step) => {
    const map = {
      IN_PROGRESS: 'bg-emerald-50 text-emerald-700 border-emerald-200',
      CALLED: 'bg-cyan-50 text-cyan-700 border-cyan-200 animate-pulse',
      QUEUED: 'bg-amber-50 text-amber-700 border-amber-200',
      BLOCKED: 'bg-slate-100 text-slate-600 border-slate-200',
      HOLD: 'bg-rose-50 text-rose-700 border-rose-200'
    };
    return map[step.status] || 'bg-slate-100 text-slate-700 border-slate-200';
  };

  return (
    <div className="space-y-6">
      {/* KPI Row */}
      <div className="grid grid-cols-2 lg:grid-cols-4 gap-4">
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Active / Called</p>
          <p className="text-2xl font-extrabold text-emerald-600 mt-1">{activeCount}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Currently inside rooms</p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Queued Steps</p>
          <p className="text-2xl font-extrabold text-cyan-600 mt-1">{queuedCount}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Auto-ordered by priority</p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Fairness Escalated (&gt;60m)</p>
          <p className="text-2xl font-extrabold text-amber-600 mt-1">{escalatedCount}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Anti-starvation aging active</p>
        </div>
        <div className="p-4 rounded-2xl bg-white border border-slate-200 shadow-sm">
          <p className="text-xs font-medium text-slate-500">Multi-Test Blocked</p>
          <p className="text-2xl font-extrabold text-indigo-600 mt-1">{blockedCount}</p>
          <p className="text-[11px] text-slate-400 mt-0.5">Awaiting prerequisite tests</p>
        </div>
      </div>

      {/* Scenario Simulator & Check-In Bar */}
      <div className="p-4 rounded-2xl bg-gradient-to-r from-white via-white to-cyan-50/70 border border-slate-200 shadow-sm flex flex-wrap items-center justify-between gap-4">
        <div className="flex flex-wrap items-center gap-2">
          <span className="text-xs font-bold text-cyan-700 uppercase tracking-wider flex items-center gap-1.5 mr-2">
            <Zap className="w-3.5 h-3.5" />
            Live Scenario Simulator:
          </span>
          <button
            disabled={simBusy}
            onClick={() => runSim(api.simulateSurge)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-amber-50 hover:bg-amber-100 border border-amber-200 text-xs font-semibold text-amber-800 transition"
          >
            <Flame className="w-3.5 h-3.5" />
            Morning Surge (+8)
          </button>
          <button
            disabled={simBusy}
            onClick={() => runSim(api.simulateEquipmentFailure)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-rose-50 hover:bg-rose-100 border border-rose-200 text-xs font-semibold text-rose-700 transition"
          >
            <Wrench className="w-3.5 h-3.5" />
            Equipment Failure
          </button>
          <button
            disabled={simBusy}
            onClick={() => runSim(api.simulateDoctorDelay)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-orange-50 hover:bg-orange-100 border border-orange-200 text-xs font-semibold text-orange-700 transition"
          >
            <UserX className="w-3.5 h-3.5" />
            Doctor +45m Delay
          </button>
          <button
            disabled={simBusy}
            onClick={() => runSim(api.resetDemo)}
            className="inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl bg-slate-100 hover:bg-slate-200 border border-slate-200 text-xs font-semibold text-slate-700 transition"
          >
            <RotateCcw className="w-3.5 h-3.5" />
            Reset Demo
          </button>
        </div>

        <button
          onClick={() => setShowCheckIn(true)}
          className="inline-flex items-center gap-2 px-4 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white text-xs font-bold shadow-md shadow-cyan-500/20 transition"
        >
          <UserPlus className="w-4 h-4" />
          Check-In Patient
        </button>
      </div>

      {/* Filter Tabs */}
      <div className="flex flex-wrap items-center gap-2">
        {['ALL', 'QUEUED', 'IN_PROGRESS', 'CALLED', 'BLOCKED', 'HOLD'].map((st) => (
          <button
            key={st}
            onClick={() => setFilterStatus(st)}
            className={`px-3 py-1.5 rounded-xl text-xs font-bold border transition ${
              filterStatus === st
                ? 'bg-cyan-50 border-cyan-300 text-cyan-700'
                : 'bg-white border-slate-200 text-slate-600 hover:text-slate-900'
            }`}
          >
            {st.replace('_', ' ')}
          </button>
        ))}
      </div>

      {/* Live Queue Table */}
      <div className="bg-white border border-slate-200 rounded-3xl overflow-hidden shadow-sm">
        <div className="overflow-x-auto">
          <table className="w-full text-left border-collapse">
            <thead>
              <tr className="border-b border-slate-200 bg-slate-50/90 text-[11px] font-bold uppercase tracking-wider text-slate-500">
                <th className="py-3.5 px-4">Token &amp; Patient</th>
                <th className="py-3.5 px-4">Test / Step</th>
                <th className="py-3.5 px-4">Assigned Resource</th>
                <th className="py-3.5 px-4">Priority Score &amp; Reason</th>
                <th className="py-3.5 px-4">Wait / ETA</th>
                <th className="py-3.5 px-4">Status</th>
                <th className="py-3.5 px-4 text-right">Actions</th>
              </tr>
            </thead>
            <tbody className="divide-y divide-slate-100 text-sm">
              {filteredSteps.map((step) => (
                <tr key={step.id} className="hover:bg-slate-50/80 transition">
                  <td className="py-3.5 px-4 whitespace-nowrap">
                    <div className="flex items-center gap-1.5">
                      <span className="px-2 py-0.5 rounded-md bg-cyan-50 border border-cyan-200 text-cyan-700 font-bold text-xs whitespace-nowrap">
                        {step.token_code}
                      </span>
                      {step.urgency_level === 'URGENT' && (
                        <span className="px-1.5 py-0.5 rounded bg-rose-50 border border-rose-200 text-rose-700 text-[10px] font-extrabold whitespace-nowrap">
                          URGENT
                        </span>
                      )}
                      {step.is_escalated && (
                        <span className="px-1.5 py-0.5 rounded bg-amber-50 border border-amber-200 text-amber-700 text-[10px] font-extrabold whitespace-nowrap">
                          FAIRNESS +
                        </span>
                      )}
                    </div>
                    <p className="font-bold text-slate-900 mt-1">{step.patient_name}</p>
                    <p className="text-[11px] text-slate-500">
                      {step.visit_type} · {step.arrival_status}
                    </p>
                  </td>

                  <td className="py-3.5 px-4">
                    <p className="font-semibold text-slate-800 text-xs">{step.test_name}</p>
                    <p className="text-[11px] text-slate-500">
                      Step #{step.step_order} · {step.estimated_duration_mins + (step.extra_delay_mins || 0)}m
                    </p>
                  </td>

                  <td className="py-3.5 px-4">
                    {step.resource_name ? (
                      <div>
                        <p className="text-xs font-semibold text-slate-800">{step.resource_name}</p>
                        <p className="text-[11px] text-cyan-700 font-semibold">{step.room_number}</p>
                      </div>
                    ) : (
                      <span className="text-xs text-slate-400 flex items-center gap-1">
                        <Lock className="w-3 h-3" /> Pending Unlock
                      </span>
                    )}
                  </td>

                  <td className="py-3.5 px-4 max-w-xs">
                    <span className="text-sm font-extrabold text-slate-900">{step.priority_score}</span>
                    <p className="text-[11px] text-slate-500 truncate" title={step.priority_reason}>
                      {step.priority_reason}
                    </p>
                  </td>

                  <td className="py-3.5 px-4">
                    <p className="text-xs font-semibold text-slate-700 flex items-center gap-1">
                      <Clock className="w-3.5 h-3.5 text-slate-400" />
                      Waited {step.wait_minutes}m
                    </p>
                    {step.eta_minutes !== null && (
                      <p className="text-[11px] text-cyan-700 font-bold mt-0.5">
                        Pos #{step.queue_position} · ETA ~{step.eta_minutes}m
                      </p>
                    )}
                  </td>

                  <td className="py-3.5 px-4">
                    <span
                      className={`inline-flex px-2.5 py-1 rounded-lg border text-[11px] font-bold ${statusPill(
                        step
                      )}`}
                    >
                      {step.status}
                    </span>
                  </td>

                  <td className="py-3.5 px-4 text-right">
                    <div className="inline-flex items-center gap-1.5">
                      {step.status === 'CALLED' && (
                        <>
                          <button
                            onClick={() => runAction(() => api.startStep(step.id), 'Started')}
                            title="Start Procedure"
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                          >
                            <Play className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => runAction(() => api.holdStep(step.id), 'Placed on Hold')}
                            title="No-Show Hold (15m)"
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                          >
                            <PauseCircle className="w-3.5 h-3.5" />
                          </button>
                        </>
                      )}

                      {step.status === 'IN_PROGRESS' && (
                        <>
                          <button
                            onClick={() => runAction(() => api.completeStep(step.id), 'Completed')}
                            title="Complete Step"
                            className="p-1.5 rounded-lg bg-emerald-50 hover:bg-emerald-100 text-emerald-700 border border-emerald-200"
                          >
                            <CheckCircle2 className="w-3.5 h-3.5" />
                          </button>
                          <button
                            onClick={() => runAction(() => api.delayStep(step.id, 15), 'Added +15m delay')}
                            title="Add +15m Unexpected Delay"
                            className="px-2 py-1 rounded-lg bg-amber-50 hover:bg-amber-100 text-amber-700 border border-amber-200 text-[10px] font-bold"
                          >
                            +15m
                          </button>
                        </>
                      )}

                      {step.status === 'HOLD' && (
                        <button
                          onClick={() => runAction(() => api.returnHoldStep(step.id), 'Returned to Queue')}
                          className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg bg-cyan-50 hover:bg-cyan-100 text-cyan-700 border border-cyan-200 text-xs font-bold"
                        >
                          <RotateCcw className="w-3 h-3" />
                          Return
                        </button>
                      )}

                      {step.status === 'QUEUED' &&
                        step.urgency_level !== 'URGENT' &&
                        ['ADMIN', 'CLINICAL_STAFF'].includes(user.role) && (
                          <button
                            onClick={() =>
                              runAction(() => api.escalateUrgent(step.visit_id), 'Escalated to Urgent')
                            }
                            title="Clinical Urgent Escalation"
                            className="p-1.5 rounded-lg bg-rose-50 hover:bg-rose-100 text-rose-700 border border-rose-200"
                          >
                            <ShieldAlert className="w-3.5 h-3.5" />
                          </button>
                        )}
                    </div>
                  </td>
                </tr>
              ))}
              {filteredSteps.length === 0 && (
                <tr>
                  <td colSpan={7} className="py-12 text-center text-slate-400 text-sm">
                    No steps match this filter. Try checking in a patient or resetting the demo!
                  </td>
                </tr>
              )}
            </tbody>
          </table>
        </div>
      </div>

      {showCheckIn && (
        <CheckInModal
          testTypes={testTypes}
          userRole={user.role}
          onClose={() => setShowCheckIn(false)}
          onSuccess={(res) => {
            setShowCheckIn(false);
            onToast(`Checked in! Token: ${res.tokenCode} (${res.arrivalStatus})`, 'success');
            onRefresh();
          }}
        />
      )}
    </div>
  );
}
