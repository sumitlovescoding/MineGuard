import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { AnimatePresence, motion } from 'framer-motion';
import {
  Activity,
  Clock,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  UserCheck,
  Wifi,
  WifiOff,
  Wind,
  X,
  Zap,
} from 'lucide-react';
import { useApp } from '../context/AppContext';
import { useUi } from '../context/UiContext';
import { ROLE_META, type UserRole } from '../types/models';
import { cn, formatDateTime } from '../utils/format';

export function DemoControlPanel({ mobile = false }: { mobile?: boolean } = {}) {
  const [open, setOpen] = useState(false);
  const {
    state,
    currentUser,
    isOnlineEffective,
    cloud,
    switchRole,
    setDemoOffline,
    syncOfflineQueue,
    advanceTimeHours,
    simulateRecurringViolation,
    simulateEnvironmentalAnomaly,
    runRiskAnalysis,
    resetDemoData,
  } = useApp();
  const { notify, confirm } = useUi();
  const navigate = useNavigate();

  const handleSwitch = (role: UserRole) => {
    const u = switchRole(role);
    notify('Role Switched', `Active session: ${u.name} (${ROLE_META[role].label})`, 'info');
    navigate(ROLE_META[role].homePath);
    setOpen(false);
  };

  const handleSync = async () => {
    if (!isOnlineEffective) {
      notify('Still Offline', 'Disable Demo Offline toggle before syncing queued reports.', 'warning');
      return;
    }
    const res = await syncOfflineQueue();
    if (cloud) {
      notify(
        res.skipped ? 'Some reports remain queued' : 'Cloud sync complete',
        res.synced + ' report(s) sent · ' + res.skipped + ' pending',
        res.skipped ? 'warning' : 'success',
      );
      return;
    }
    if (res.synced === 0) {
      notify('Queue Clear', 'No pending offline reports in IndexedDB.', 'info');
    } else {
      notify(
        'Local Demo Sync Complete',
        `Merged ${res.synced} queued report(s) into shared frontend store (${res.skipped} duplicates skipped).`,
        'success',
      );
    }
  };

  const handleAdvance = () => {
    const res = advanceTimeHours(48);
    notify(
      'Demo Clock +48h',
      res.newlyOverdue > 0
        ? `Escalated ${res.newlyOverdue} overdue corrective action(s) with audit records.`
        : 'Clock advanced. No new overdue deadlines crossed.',
      res.newlyOverdue > 0 ? 'warning' : 'info',
    );
  };

  const handleRecurring = () => {
    const res = simulateRecurringViolation();
    notify(
      'Recurring Violations Injected',
      `Added ${res.count} PPE violations in ${res.zoneName}. Rule 01 alert triggered.`,
      'warning',
    );
  };

  const handleEnvAnomaly = () => {
    const r = simulateEnvironmentalAnomaly('mine-jhr');
    notify(
      'Environmental Anomaly Simulated',
      `PM2.5 ${r.pm25} µg/m³ · pH ${r.waterPh} logged at Jharia Sector-IV.`,
      'error',
    );
  };

  const handleRisk = () => {
    const res = runRiskAnalysis();
    notify(
      'Rule-Based Risk Analysis',
      `${res.totalAlerts} active rule alert(s) evaluated (${res.newAlerts} new).`,
      res.newAlerts > 0 ? 'warning' : 'success',
    );
  };

  const handleReset = async () => {
    const ok = await confirm({
      title: 'Reset Demonstration Data',
      message:
        'Restore all mines, incidents, corrective actions, compliance records, IndexedDB queue, and audit logs back to the initial seeded state?',
      confirmLabel: 'Reset Data',
      danger: true,
    });
    if (ok) {
      await resetDemoData();
      setOpen(false);
      navigate(ROLE_META[currentUser!.role].homePath);
      notify('Demo Data Restored', 'All local state and offline queue returned to baseline.', 'success');
    }
  };

  return (
    <div className={mobile ? 'relative no-print' : 'hidden lg:block fixed bottom-2 left-3 z-[800] no-print'}>
      <AnimatePresence>
        {open && (
          <motion.div
            initial={{ opacity: 0, y: 12, scale: 0.98 }}
            animate={{ opacity: 1, y: 0, scale: 1 }}
            exit={{ opacity: 0, y: 10, scale: 0.98 }}
            transition={{ duration: 0.18 }}
            className="fixed top-14 left-3 lg:static mb-2 max-h-[68dvh] overflow-y-auto w-[min(310px,92vw)] sm:w-[340px] bg-carbon text-paper border border-carbon-600 shadow-panel"
          >
            <div className="px-4 py-3 border-b border-white/10 flex items-center justify-between">
              <div>
                <p className="font-mono text-[10px] uppercase tracking-[0.18em] text-ember">
                  Demo Control Strip
                </p>
                <p className="text-[11px] text-limestone-300 font-mono mt-0.5 tabular-nums">
                  {formatDateTime(state.currentTimeIso)} · {isOnlineEffective ? 'ONLINE' : 'OFFLINE'}
                </p>
              </div>
              <button
                onClick={() => setOpen(false)}
                className="p-1 text-limestone-400 hover:text-paper transition-colors"
                aria-label="Close demo panel"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="p-3.5 space-y-3.5 ">
              {cloud ? (
                <p className="text-xs text-limestone-300">
                  Firebase account · Sign out to change roles. Offline simulation queues incident reports
                  only.
                </p>
              ) : (
                <div>
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-400 mb-2 flex items-center gap-1.5">
                    <UserCheck className="w-3 h-3" /> Switch Role
                  </p>
                  <div className="grid grid-cols-2 gap-1.5">
                    {(Object.keys(ROLE_META) as UserRole[]).map((role) => (
                      <button
                        key={role}
                        onClick={() => handleSwitch(role)}
                        className={cn(
                          'px-2.5 py-2 text-left text-[11px] font-medium border transition-colors',
                          currentUser?.role === role
                            ? 'bg-ember border-ember text-paper'
                            : 'bg-white/5 border-white/10 text-limestone-200 hover:bg-white/10',
                        )}
                      >
                        <span className="block font-semibold">{ROLE_META[role].shortLabel}</span>
                        <span className="font-mono text-[9px] opacity-75">{ROLE_META[role].badge}</span>
                      </button>
                    ))}
                  </div>
                </div>
              )}{' '}
              {/* Offline + sync */}
              <div className="pt-2.5 border-t border-white/10 grid grid-cols-2 gap-1.5">
                <button
                  onClick={() => {
                    setDemoOffline(!state.demoOffline);
                    notify(
                      !state.demoOffline ? 'Demo Offline Active' : 'Back Online',
                      !state.demoOffline
                        ? 'Field reports will queue locally in IndexedDB.'
                        : 'You can now sync pending offline reports.',
                      !state.demoOffline ? 'warning' : 'success',
                    );
                  }}
                  className={cn(
                    'flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-mono uppercase tracking-wider border transition-colors',
                    state.demoOffline
                      ? 'bg-critical/90 border-critical text-paper'
                      : 'bg-white/5 border-white/15 text-limestone-200 hover:bg-white/10',
                  )}
                >
                  {state.demoOffline ? <WifiOff className="w-3.5 h-3.5" /> : <Wifi className="w-3.5 h-3.5" />}
                  {state.demoOffline ? 'Offline On' : 'Toggle Offline'}
                </button>
                <button
                  onClick={handleSync}
                  className="flex items-center justify-center gap-1.5 px-2.5 py-2 text-[11px] font-mono uppercase tracking-wider border border-white/15 bg-white/5 text-limestone-200 hover:bg-forest hover:border-forest transition-colors"
                >
                  <RefreshCw className="w-3.5 h-3.5" />
                  Sync ({state.offlineQueue.length})
                </button>
              </div>
              {(!cloud || cloud.isAdmin) && (
                <div className="pt-2.5 border-t border-white/10 space-y-1.5">
                  <p className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-400 mb-1">
                    {cloud ? 'Shared demo · affects all users' : 'Workflow Triggers'}
                  </p>
                  <button
                    onClick={handleAdvance}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs bg-white/5 hover:bg-white/12 border border-white/10 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Clock className="w-3.5 h-3.5 text-ember" /> Advance Time (+48h)
                    </span>
                    <span className="font-mono text-[9px] text-limestone-400">CLOCK</span>
                  </button>
                  <button
                    onClick={handleRecurring}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs bg-white/5 hover:bg-white/12 border border-white/10 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Zap className="w-3.5 h-3.5 text-ember" /> Simulate Recurring Violation
                    </span>
                    <span className="font-mono text-[9px] text-limestone-400">RULE 01</span>
                  </button>
                  <button
                    onClick={handleEnvAnomaly}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs bg-white/5 hover:bg-white/12 border border-white/10 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Wind className="w-3.5 h-3.5 text-critical" /> Simulate Env Anomaly
                    </span>
                    <span className="font-mono text-[9px] text-limestone-400">RULE 04</span>
                  </button>
                  <button
                    onClick={handleRisk}
                    className="w-full flex items-center justify-between px-3 py-2 text-xs bg-white/5 hover:bg-white/12 border border-white/10 transition-colors"
                  >
                    <span className="flex items-center gap-2">
                      <Activity className="w-3.5 h-3.5 text-[#8BB695]" /> Run Risk Analysis
                    </span>
                    <span className="font-mono text-[9px] text-limestone-400">RULES</span>
                  </button>
                </div>
              )}{' '}
              {!cloud && (
                <div className="pt-2.5 border-t border-white/10">
                  <button
                    onClick={handleReset}
                    className="w-full flex items-center justify-center gap-2 px-3 py-2 text-[11px] font-mono uppercase tracking-wider text-[#E67E79] border border-critical/40 hover:bg-critical hover:text-paper transition-colors"
                  >
                    <RotateCcw className="w-3.5 h-3.5" /> Reset Demo Data
                  </button>
                  <p className="text-[10px] text-limestone-400 mt-2 leading-snug">
                    Practice data stays on this device. Sign out to return to Firebase login.
                  </p>
                </div>
              )}
            </div>
          </motion.div>
        )}
      </AnimatePresence>

      <button
        aria-label="Demo controls"
        onClick={() => setOpen((o) => !o)}
        className={cn(
          'flex items-center gap-2 px-2 py-2 lg:px-3.5 lg:py-2.5 text-xs font-mono uppercase tracking-[0.14em] shadow-panel border transition-colors',
          open
            ? 'bg-ember border-ember text-paper'
            : 'bg-carbon border-carbon-700 text-paper hover:bg-ember hover:border-ember',
        )}
      >
        <SlidersHorizontal className="w-3.5 h-3.5" />
        {mobile ? <span className="hidden min-[370px]:inline">Demo</span> : <span>Demo Controls</span>}
        {!mobile && state.offlineQueue.length > 0 && (
          <span className="px-1.5 py-0.5 bg-ember text-paper text-[10px] font-bold">
            {state.offlineQueue.length}
          </span>
        )}
      </button>
    </div>
  );
}
