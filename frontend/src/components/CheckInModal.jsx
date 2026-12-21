import React, { useState } from 'react';
import { X, UserPlus, AlertCircle, Layers, Clock } from 'lucide-react';
import { api } from '../api';

export default function CheckInModal({ testTypes, userRole, onClose, onSuccess }) {
  const [fullName, setFullName] = useState('');
  const [age, setAge] = useState(36);
  const [gender, setGender] = useState('M');
  const [phone, setPhone] = useState('9820112200');
  const [visitType, setVisitType] = useState('WALK_IN');
  const [scheduledOffsetMins, setScheduledOffsetMins] = useState(0);
  const [urgencyLevel, setUrgencyLevel] = useState('NORMAL');
  const [selectedTestIds, setSelectedTestIds] = useState([1]);
  const [loading, setLoading] = useState(false);
  const [error, setError] = useState('');

  const canMarkUrgent = ['ADMIN', 'CLINICAL_STAFF'].includes(userRole);

  const toggleTest = (id) => {
    setSelectedTestIds((prev) =>
      prev.includes(id) ? prev.filter((x) => x !== id) : [...prev, id]
    );
  };

  const hasDiagnostic = selectedTestIds.some((id) => {
    const tt = testTypes.find((t) => t.id === id);
    return tt && !tt.requires_prerequisite_results;
  });
  const hasConsult = selectedTestIds.some((id) => {
    const tt = testTypes.find((t) => t.id === id);
    return tt && tt.requires_prerequisite_results;
  });

  const handleSubmit = async (e) => {
    e.preventDefault();
    if (selectedTestIds.length === 0) {
      setError('Select at least one test or consultation.');
      return;
    }
    setLoading(true);
    setError('');

    let scheduledTime = null;
    if (visitType === 'APPOINTMENT') {
      scheduledTime = new Date(Date.now() + Number(scheduledOffsetMins) * 60000).toISOString();
    }

    try {
      const res = await api.checkIn({
        fullName,
        age,
        gender,
        phone,
        visitType,
        scheduledTime,
        urgencyLevel,
        testTypeIds: selectedTestIds
      });
      onSuccess(res);
    } catch (err) {
      setError(err.message);
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="fixed inset-0 z-50 bg-slate-900/50 backdrop-blur-sm flex items-center justify-center p-4">
      <div className="bg-white border border-slate-200 rounded-3xl w-full max-w-2xl max-h-[90vh] overflow-y-auto shadow-2xl">
        <div className="flex items-center justify-between px-6 py-4 border-b border-slate-200 sticky top-0 bg-white/95 backdrop-blur z-10">
          <div className="flex items-center gap-2.5">
            <div className="w-8 h-8 rounded-xl bg-cyan-50 border border-cyan-200 flex items-center justify-center text-cyan-700">
              <UserPlus className="w-4 h-4" />
            </div>
            <div>
              <h3 className="text-base font-bold text-slate-900">Smart Patient Check-In</h3>
              <p className="text-[11px] text-slate-500">Auto-routes to least-loaded station &amp; builds multi-test DAG</p>
            </div>
          </div>
          <button onClick={onClose} className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 hover:bg-slate-100">
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="p-6 space-y-5">
          {error && (
            <div className="p-3 rounded-xl bg-rose-50 border border-rose-200 text-rose-700 text-xs font-medium">
              {error}
            </div>
          )}

          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Patient Full Name</label>
              <input
                type="text"
                required
                value={fullName}
                onChange={(e) => setFullName(e.target.value)}
                placeholder="e.g. Neha Deshmukh"
                className="w-full px-3.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-cyan-500 focus:bg-white"
              />
            </div>
            <div className="grid grid-cols-3 gap-2">
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Age</label>
                <input
                  type="number"
                  min="1"
                  max="120"
                  value={age}
                  onChange={(e) => setAge(e.target.value)}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-cyan-500 focus:bg-white"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Gender</label>
                <select
                  value={gender}
                  onChange={(e) => setGender(e.target.value)}
                  className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-cyan-500 focus:bg-white"
                >
                  <option value="M">M</option>
                  <option value="F">F</option>
                  <option value="Other">Other</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Phone</label>
                <input
                  type="text"
                  value={phone}
                  onChange={(e) => setPhone(e.target.value)}
                  className="w-full px-2.5 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-sm text-slate-900 focus:outline-none focus:border-cyan-500 focus:bg-white"
                />
              </div>
            </div>
          </div>

          {/* Visit Type & Arrival Simulation */}
          <div className="grid sm:grid-cols-2 gap-4">
            <div>
              <label className="block text-xs font-semibold text-slate-700 mb-1.5">Visit Type</label>
              <div className="grid grid-cols-2 gap-2">
                {['WALK_IN', 'APPOINTMENT'].map((vt) => (
                  <button
                    key={vt}
                    type="button"
                    onClick={() => setVisitType(vt)}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                      visitType === vt
                        ? 'bg-cyan-50 border-cyan-300 text-cyan-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:text-slate-900'
                    }`}
                  >
                    {vt === 'WALK_IN' ? 'Walk-In' : 'Appointment'}
                  </button>
                ))}
              </div>
            </div>

            {visitType === 'APPOINTMENT' ? (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5 flex items-center gap-1">
                  <Clock className="w-3.5 h-3.5 text-cyan-600" />
                  Arrival Timing (Demo Rule)
                </label>
                <select
                  value={scheduledOffsetMins}
                  onChange={(e) => setScheduledOffsetMins(Number(e.target.value))}
                  className="w-full px-3 py-2.5 rounded-xl bg-slate-50 border border-slate-300 text-xs text-slate-900 focus:outline-none focus:border-cyan-500 focus:bg-white"
                >
                  <option value={0}>On-Time (Scheduled Now → +300 pts)</option>
                  <option value={120}>2 Hours Early (Early Pool → +50 pts)</option>
                  <option value={-45}>45 Mins Late (Late Grace → +80 pts)</option>
                </select>
              </div>
            ) : (
              <div>
                <label className="block text-xs font-semibold text-slate-700 mb-1.5">Clinical Priority</label>
                <div className="grid grid-cols-2 gap-2">
                  <button
                    type="button"
                    onClick={() => setUrgencyLevel('NORMAL')}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition ${
                      urgencyLevel === 'NORMAL'
                        ? 'bg-slate-200 border-slate-300 text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    Normal
                  </button>
                  <button
                    type="button"
                    disabled={!canMarkUrgent}
                    onClick={() => setUrgencyLevel('URGENT')}
                    title={canMarkUrgent ? 'Authorize Urgent Case' : 'Only Clinical Staff / Admin can authorize Urgent'}
                    className={`py-2.5 rounded-xl text-xs font-bold border transition disabled:opacity-40 ${
                      urgencyLevel === 'URGENT'
                        ? 'bg-rose-50 border-rose-300 text-rose-700'
                        : 'bg-slate-50 border-slate-200 text-slate-600'
                    }`}
                  >
                    Urgent (+1000)
                  </button>
                </div>
                {!canMarkUrgent && (
                  <p className="text-[10px] text-slate-500 mt-1">Only Clinical Triage / Admin can mark Urgent.</p>
                )}
              </div>
            )}
          </div>

          {/* Multi-Test Selector */}
          <div>
            <label className="block text-xs font-semibold text-slate-700 mb-2 flex items-center gap-1.5">
              <Layers className="w-3.5 h-3.5 text-cyan-600" />
              Select Tests &amp; Consultations ({selectedTestIds.length} selected)
            </label>
            <div className="grid sm:grid-cols-2 gap-2 max-h-52 overflow-y-auto pr-1">
              {testTypes.map((tt) => {
                const selected = selectedTestIds.includes(tt.id);
                return (
                  <button
                    key={tt.id}
                    type="button"
                    onClick={() => toggleTest(tt.id)}
                    className={`p-3 rounded-xl border text-left transition flex items-center justify-between ${
                      selected
                        ? 'bg-cyan-50 border-cyan-300 text-slate-900'
                        : 'bg-slate-50 border-slate-200 text-slate-600 hover:border-slate-300'
                    }`}
                  >
                    <div>
                      <p className="text-xs font-bold">{tt.name}</p>
                      <p className="text-[10px] text-slate-500">
                        {tt.category} · {tt.default_duration_mins}m
                        {tt.requires_prerequisite_results ? ' · Consultation' : ''}
                      </p>
                    </div>
                    <span className="text-[10px] font-mono px-2 py-0.5 rounded bg-white border border-slate-200 text-slate-700">
                      {tt.code}
                    </span>
                  </button>
                );
              })}
            </div>

            {hasDiagnostic && hasConsult && (
              <div className="mt-3 p-3 rounded-xl bg-indigo-50 border border-indigo-200 flex items-center gap-2 text-xs text-indigo-800">
                <AlertCircle className="w-4 h-4 shrink-0" />
                Multi-Test Dependency Active: Consultation will stay <strong>BLOCKED</strong> until all selected diagnostic tests complete.
              </div>
            )}
          </div>

          <div className="flex justify-end gap-3 pt-2 border-t border-slate-200">
            <button
              type="button"
              onClick={onClose}
              className="px-4 py-2.5 rounded-xl bg-slate-100 hover:bg-slate-200 text-xs font-semibold text-slate-700"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={loading}
              className="px-6 py-2.5 rounded-xl bg-gradient-to-r from-cyan-500 to-blue-600 hover:from-cyan-600 hover:to-blue-700 text-white text-xs font-bold shadow-md shadow-cyan-500/20"
            >
              {loading ? 'Checking In...' : 'Generate Token & Route'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
