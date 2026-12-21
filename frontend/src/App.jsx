import React, { useState, useEffect, useCallback } from 'react';
import {
  Activity,
  LayoutDashboard,
  Stethoscope,
  BarChart3,
  Search,
  LogOut,
  RefreshCw,
  CheckCircle2,
  AlertCircle
} from 'lucide-react';
import { api, clearAuth, getSavedUser, getToken } from './api';
import LoginView from './components/LoginView';
import CommandCentre from './components/CommandCentre';
import StationsConsole from './components/StationsConsole';
import AnalyticsView from './components/AnalyticsView';
import PatientTracker from './components/PatientTracker';

export default function App() {
  const [user, setUser] = useState(() => (getToken() ? getSavedUser() : null));
  const [publicTrackerMode, setPublicTrackerMode] = useState(false);
  const [activeTab, setActiveTab] = useState('queue');
  const [queueData, setQueueData] = useState(null);
  const [testTypes, setTestTypes] = useState([]);
  const [toast, setToast] = useState(null);

  const showToast = useCallback((message, type = 'success') => {
    setToast({ message, type });
    setTimeout(() => setToast(null), 4000);
  }, []);

  const fetchLive = useCallback(async () => {
    if (!getToken()) return;
    try {
      const [q, tt] = await Promise.all([api.getLiveQueue(), api.getTestTypes()]);
      setQueueData(q);
      setTestTypes(tt);
    } catch (err) {
      if (err.message.includes('JWT') || err.message.includes('Authentication')) {
        clearAuth();
        setUser(null);
      }
    }
  }, []);

  useEffect(() => {
    if (user) {
      fetchLive();
      const timer = setInterval(fetchLive, 5000);
      return () => clearInterval(timer);
    }
  }, [user, fetchLive]);

  if (publicTrackerMode) {
    return <PatientTracker onBack={() => setPublicTrackerMode(false)} />;
  }

  if (!user) {
    return (
      <LoginView
        onLoginSuccess={(u) => setUser(u)}
        onOpenTracker={() => setPublicTrackerMode(true)}
      />
    );
  }

  const handleLogout = () => {
    clearAuth();
    setUser(null);
    setQueueData(null);
  };

  const navItems = [
    { id: 'queue', label: 'Command Centre', icon: LayoutDashboard },
    { id: 'stations', label: 'Doctors & Stations', icon: Stethoscope },
    { id: 'analytics', label: 'Analytics & Bottlenecks', icon: BarChart3 },
    { id: 'tracker', label: 'Patient Self-Tracker', icon: Search }
  ];

  return (
    <div className="min-h-screen bg-slate-50 text-slate-900 flex flex-col">
      {/* Top Navigation */}
      <header className="sticky top-0 z-40 bg-white/90 backdrop-blur-xl border-b border-slate-200/80 shadow-sm shadow-slate-200/40">
        <div className="w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 h-16 flex items-center justify-between gap-4">
          <div className="flex items-center gap-3 shrink-0">
            <div className="w-9 h-9 rounded-xl bg-gradient-to-br from-cyan-500 to-blue-600 flex items-center justify-center shadow-md shadow-cyan-500/20">
              <Activity className="w-5 h-5 text-white" />
            </div>
            <div className="flex items-center gap-2.5">
              <span className="text-base font-extrabold tracking-tight text-slate-900 whitespace-nowrap">
                The Intelligent <span className="text-cyan-600">Queue</span>
              </span>
              <span className="hidden xl:inline-block px-2 py-0.5 rounded-md bg-emerald-50 border border-emerald-200 text-emerald-700 text-[10px] font-bold whitespace-nowrap">
                LIVE · 5s SYNC
              </span>
            </div>
          </div>

          {/* Nav Tabs */}
          <nav className="hidden md:flex items-center gap-1 bg-slate-100/90 p-1 rounded-2xl border border-slate-200 shrink-0">
            {navItems.map((item) => {
              const Icon = item.icon;
              const active = activeTab === item.id;
              return (
                <button
                  key={item.id}
                  onClick={() => setActiveTab(item.id)}
                  className={`inline-flex items-center gap-2 px-3.5 py-2 rounded-xl text-xs font-bold whitespace-nowrap transition ${
                    active
                      ? 'bg-white text-cyan-700 border border-slate-200 shadow-sm'
                      : 'text-slate-600 hover:text-slate-900 border border-transparent'
                  }`}
                >
                  <Icon className="w-3.5 h-3.5 shrink-0" />
                  <span>{item.label}</span>
                </button>
              );
            })}
          </nav>

          {/* Right User Actions */}
          <div className="flex items-center gap-2.5 shrink-0">
            <button
              onClick={fetchLive}
              title="Refresh Now"
              className="p-2 rounded-xl bg-white border border-slate-200 hover:border-slate-300 text-slate-600 hover:text-slate-900 shadow-sm transition"
            >
              <RefreshCw className="w-4 h-4" />
            </button>

            <div className="hidden lg:block text-right pl-2.5 border-l border-slate-200">
              <p className="text-xs font-bold text-slate-900 leading-none whitespace-nowrap">{user.name}</p>
              <p className="text-[10px] text-cyan-600 font-semibold mt-1 whitespace-nowrap">{user.role}</p>
            </div>

            <button
              onClick={handleLogout}
              title="Sign Out"
              className="p-2 rounded-xl bg-white border border-slate-200 hover:border-rose-300 text-slate-500 hover:text-rose-600 shadow-sm transition"
            >
              <LogOut className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Mobile Nav */}
        <div className="md:hidden flex overflow-x-auto gap-1.5 px-4 pb-3">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = activeTab === item.id;
            return (
              <button
                key={item.id}
                onClick={() => setActiveTab(item.id)}
                className={`shrink-0 inline-flex items-center gap-1.5 px-3 py-1.5 rounded-xl text-xs font-bold border ${
                  active
                    ? 'bg-cyan-50 text-cyan-700 border-cyan-200'
                    : 'bg-white text-slate-600 border-slate-200'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                {item.label}
              </button>
            );
          })}
        </div>
      </header>

      {/* Main Content */}
      <main className="flex-1 w-full max-w-[1600px] mx-auto px-4 sm:px-6 lg:px-8 py-6">
        {activeTab === 'queue' && (
          <CommandCentre
            queueData={queueData}
            testTypes={testTypes}
            user={user}
            onRefresh={fetchLive}
            onToast={showToast}
          />
        )}
        {activeTab === 'stations' && (
          <StationsConsole queueData={queueData} user={user} onRefresh={fetchLive} onToast={showToast} />
        )}
        {activeTab === 'analytics' && <AnalyticsView refreshTrigger={queueData?.generatedAt} />}
        {activeTab === 'tracker' && <PatientTracker />}
      </main>

      {/* Toast Notification */}
      {toast && (
        <div className="fixed bottom-5 right-5 z-50 animate-bounce">
          <div
            className={`px-4 py-3 rounded-2xl border shadow-xl flex items-center gap-2.5 text-xs font-bold ${
              toast.type === 'error'
                ? 'bg-rose-50 border-rose-200 text-rose-800'
                : 'bg-white border-cyan-200 text-slate-800'
            }`}
          >
            {toast.type === 'error' ? (
              <AlertCircle className="w-4 h-4 text-rose-600" />
            ) : (
              <CheckCircle2 className="w-4 h-4 text-emerald-600" />
            )}
            {toast.message}
          </div>
        </div>
      )}
    </div>
  );
}
