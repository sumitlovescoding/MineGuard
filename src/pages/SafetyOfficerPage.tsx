import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { Camera, ClipboardCheck, Edit3, MapPin, RefreshCw, Trash2, Wifi, WifiOff } from 'lucide-react';
import {
  FieldLabel,
  Modal,
  SectionEyebrow,
  SeverityPill,
  StatusTag,
  btnAccent,
  btnPrimary,
  btnSecondary,
  inputCls,
} from '../components/EditorialPrimitives';
import { useApp } from '../context/AppContext';
import { useUi } from '../context/UiContext';
import type { OfflineQueuedReport, Severity } from '../types/models';
import { cn, formatDateTime, formatRelative } from '../utils/format';

export function SafetyOfficerPage({ onOpenReportModal }: { onOpenReportModal: () => void }) {
  const {
    state,
    currentUser,
    cloud,
    isOnlineEffective,
    setDemoOffline,
    syncOfflineQueue,
    updateQueuedReport,
    deleteQueuedReport,
    createIncident,
    deleteDraftIncident,
  } = useApp();
  const { notify, confirm } = useUi();
  const navigate = useNavigate();

  const [editingQueue, setEditingQueue] = useState<OfflineQueuedReport | null>(null);
  const [editTitle, setEditTitle] = useState('');
  const [editDesc, setEditDesc] = useState('');
  const [editSeverity, setEditSeverity] = useState<Severity>('high');
  const [syncing, setSyncing] = useState(false);

  const drafts = state.incidents.filter((i) => i.isDraft && i.reportedByUserId === currentUser?.id);
  const myReports = state.incidents.filter((i) => !i.isDraft).slice(0, 8);

  const handleSyncNow = async () => {
    if (!isOnlineEffective) {
      notify(
        'Device Offline',
        'Turn off Demo Offline toggle to synchronize queued local reports.',
        'warning',
      );
      return;
    }
    setSyncing(true);
    try {
      const res = await syncOfflineQueue();
      notify(
        cloud
          ? res.skipped
            ? 'Some reports remain queued'
            : 'Cloud sync complete'
          : 'Local Demo Sync Complete',
        cloud
          ? res.synced + ' sent · ' + res.skipped + ' pending'
          : `Synchronized ${res.synced} report(s) into the shared dataset (${res.skipped} skipped as duplicates).`,
        cloud && res.skipped ? 'warning' : res.synced > 0 ? 'success' : 'info',
      );
    } finally {
      setSyncing(false);
    }
  };

  const openEditQueue = (item: OfflineQueuedReport) => {
    setEditingQueue(item);
    setEditTitle(item.payload.title);
    setEditDesc(item.payload.description);
    setEditSeverity(item.payload.severity);
  };

  const saveEditQueue = async () => {
    if (!editingQueue) return;
    if (!editTitle.trim()) return notify('Title required', undefined, 'error');
    await updateQueuedReport(editingQueue.id, {
      title: editTitle.trim(),
      description: editDesc.trim(),
      severity: editSeverity,
    });
    notify('Queued Report Updated', `${editingQueue.localRef} updated inside IndexedDB.`, 'success');
    setEditingQueue(null);
  };

  return (
    <div className="space-y-6 max-w-5xl mx-auto">
      {/* Mobile-first Field Safety Banner */}
      <section className="bg-carbon text-paper border border-carbon/20 overflow-hidden">
        <div className="grid grid-cols-1 md:grid-cols-12">
          <div className="md:col-span-7 p-6 sm:p-8 flex flex-col justify-between">
            <div>
              <div className="flex flex-wrap items-center gap-2 font-mono text-[10px] uppercase tracking-[0.18em]">
                <span className="text-ember">Field operations</span>
                <span className="text-limestone-500">·</span>
                <span className="text-limestone-300">{currentUser?.badgeNumber}</span>
              </div>
              <h1 className="font-display text-4xl sm:text-5xl font-bold uppercase leading-[0.9] mt-2">
                Safety Officer
                <br />
                Field Hub
              </h1>
              <p className="text-xs sm:text-sm text-limestone-300 mt-3 leading-relaxed">
                {currentUser?.name} · {state.mines.find((m) => m.id === currentUser?.assignedMineId)?.name}
              </p>
            </div>

            <div className="mt-6 grid sm:grid-cols-2 gap-3">
              <button
                onClick={onOpenReportModal}
                className="flex items-center justify-center gap-2.5 bg-ember hover:bg-ember-hover text-paper py-4 px-5 text-sm font-bold uppercase tracking-[0.12em] transition-colors"
              >
                <Camera className="w-5 h-5" />
                <span>Report Incident</span>
              </button>
              <button
                onClick={() => navigate('/inspections?focus=new')}
                className="flex items-center justify-center gap-2.5 border border-white/25 hover:bg-white/10 text-paper py-4 px-5 text-sm font-bold uppercase tracking-[0.12em] transition-colors"
              >
                <ClipboardCheck className="w-5 h-5" />
                <span>New Inspection</span>
              </button>
            </div>
          </div>

          <div className="hidden md:block md:col-span-5 relative min-h-[180px] md:min-h-full">
            <img
              src="/images/field-safety.jpg"
              alt="Field safety officer on bench"
              className="absolute inset-0 w-full h-full object-cover"
            />
          </div>
        </div>
      </section>

      {/* Step 03: Offline Synchronization Control Panel */}
      <section className="bg-paper border border-carbon/15 p-5 sm:p-6">
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4 pb-4 hairline-b">
          <div>
            <SectionEyebrow index="02">Local sync queue</SectionEyebrow>
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-carbon mt-1">
              Connectivity &amp; Pending Reports
            </h2>
            <p className="text-xs text-limestone-600 mt-1">
              {cloud
                ? 'Sync sends reports and photos to the shared mine network. Failed uploads stay here for retry.'
                : 'Sync saves reports in this browser only.'}
            </p>
          </div>
          <div className="flex flex-wrap items-center gap-2">
            <button
              onClick={() => {
                setDemoOffline(!state.demoOffline);
                notify(
                  !state.demoOffline ? 'Offline Mode Active' : 'Online Mode Restored',
                  !state.demoOffline
                    ? 'New reports will save to IndexedDB queue.'
                    : 'Press Sync Now to merge queued reports.',
                  !state.demoOffline ? 'warning' : 'success',
                );
              }}
              className={cn(
                'flex items-center gap-2 px-4 py-3 text-xs font-mono uppercase tracking-wider border transition-colors',
                state.demoOffline
                  ? 'bg-critical border-critical text-paper'
                  : 'bg-forest-light border-forest/30 text-forest-dark hover:bg-forest hover:text-paper',
              )}
            >
              {isOnlineEffective ? <Wifi className="w-4 h-4" /> : <WifiOff className="w-4 h-4" />}
              <span>
                {state.demoOffline
                  ? 'Offline (Demo On)'
                  : isOnlineEffective
                    ? 'Online · Go Offline'
                    : 'Device offline'}
              </span>
            </button>
            <button
              onClick={handleSyncNow}
              disabled={!isOnlineEffective || syncing || state.offlineQueue.length === 0}
              className={cn(btnPrimary, 'py-3')}
            >
              <RefreshCw className={cn('w-4 h-4', syncing && 'animate-spin')} />
              <span>Sync Now ({state.offlineQueue.length})</span>
            </button>
          </div>
        </div>

        {/* Queued reports list */}
        <div className="mt-4">
          {state.offlineQueue.length === 0 ? (
            <div className="py-6 text-center bg-limestone-50 border border-dashed border-carbon/20 font-mono text-xs text-limestone-600">
              Sync queue empty. Toggle <strong>Go Offline</strong> above and submit an incident to test
              IndexedDB queueing.
            </div>
          ) : (
            <div className="divide-y divide-carbon/10 border border-carbon/15">
              {state.offlineQueue.map((item) => (
                <div
                  key={item.id}
                  className="p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 bg-ochre-light/30"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono text-[10px] font-semibold text-ember">{item.localRef}</span>
                      <SeverityPill severity={item.payload.severity} />
                      <StatusTag status="Pending Sync" />
                    </div>
                    <div className="text-sm font-bold text-carbon">{item.payload.title}</div>
                    <div className="font-mono text-[10px] text-limestone-600 mt-0.5 flex flex-wrap items-center gap-2">
                      <span>{item.payload.category}</span>
                      <span>·</span>
                      <span className="inline-flex items-center gap-1">
                        <MapPin className="w-3 h-3" /> {item.payload.lat.toFixed(4)},{' '}
                        {item.payload.lng.toFixed(4)}
                      </span>
                      <span>·</span>
                      <span>{formatDateTime(item.createdAt)}</span>
                    </div>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <button onClick={() => openEditQueue(item)} className={btnSecondary}>
                      <Edit3 className="w-3.5 h-3.5" /> Edit
                    </button>
                    <button
                      onClick={async () => {
                        const ok = await confirm({
                          title: 'Delete Queued Report',
                          message: `Remove ${item.localRef} from IndexedDB before syncing?`,
                          confirmLabel: 'Delete',
                          danger: true,
                        });
                        if (ok) {
                          await deleteQueuedReport(item.id);
                          notify('Deleted', `${item.localRef} removed from queue.`, 'info');
                        }
                      }}
                      className="p-2.5 border border-critical/30 text-critical hover:bg-critical hover:text-paper transition-colors"
                      aria-label="Delete queued report"
                    >
                      <Trash2 className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              ))}
            </div>
          )}
        </div>
      </section>

      <div className="buttons">
        <button className={btnSecondary} onClick={() => navigate('/actions?mineOnly=1')}>
          My tasks ·{' '}
          {
            state.correctiveActions.filter(
              (a) => a.assignedToUserId === currentUser?.id && a.status !== 'Resolved',
            ).length
          }
        </button>
        <button className={btnSecondary} onClick={() => navigate('/inspections')}>
          Inspection history
        </button>
      </div>
      {/* Saved Drafts */}
      {drafts.length > 0 && (
        <section className="bg-paper border border-carbon/15 p-5">
          <SectionEyebrow index="DRAFTS">Saved Local Drafts ({drafts.length})</SectionEyebrow>
          <div className="mt-3 divide-y divide-carbon/10">
            {drafts.map((d) => (
              <div key={d.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                <div>
                  <div className="text-sm font-bold text-carbon">{d.title}</div>
                  <div className="font-mono text-[10px] text-limestone-600">
                    {d.referenceCode} · {d.category}
                  </div>
                </div>
                <div className="flex gap-2">
                  <button
                    onClick={async () => {
                      const { id, referenceCode, updatedAt, ...rest } = d;
                      const res = await createIncident({
                        ...rest,
                        isDraft: false,
                        reportedAt: state.currentTimeIso,
                      });
                      deleteDraftIncident(id);
                      notify(res.queued ? 'Report queued' : 'Draft submitted', d.title, 'success');
                    }}
                    className={btnAccent}
                  >
                    Submit Now
                  </button>
                  <button onClick={() => deleteDraftIncident(d.id)} className={btnSecondary}>
                    Discard
                  </button>
                </div>
              </div>
            ))}
          </div>
        </section>
      )}

      {/* Recent Field Submissions */}
      <section className="bg-paper border border-carbon/15">
        <div className="px-5 py-4 hairline-b flex items-center justify-between">
          <div>
            <SectionEyebrow index="FEED">Recent Field Log</SectionEyebrow>
            <h2 className="font-display text-2xl font-bold uppercase text-carbon mt-1">
              Submitted Incidents
            </h2>
          </div>
          <button onClick={() => navigate('/incidents')} className={btnSecondary}>
            Full Registry
          </button>
        </div>
        <div className="divide-y divide-carbon/10">
          {myReports.map((inc) => (
            <button
              key={inc.id}
              onClick={() => navigate(`/incidents?focus=${inc.id}`)}
              className="w-full text-left px-5 py-4 hover:bg-limestone-50 flex flex-wrap items-center justify-between gap-2"
            >
              <div className="min-w-0">
                <div className="flex items-center gap-2 mb-1">
                  <span className="font-mono text-[10px] font-semibold text-ember">{inc.referenceCode}</span>
                  <SeverityPill severity={inc.severity} />
                  {inc.source === 'offline_sync' && (
                    <span className="font-mono text-[9px] bg-carbon text-paper px-1.5 py-0.5 uppercase">
                      Synced
                    </span>
                  )}
                </div>
                <div className="text-sm font-bold text-carbon">{inc.title}</div>
                <div className="font-mono text-[10px] text-limestone-600 mt-0.5">
                  {inc.category} · {formatRelative(inc.reportedAt, state.currentTimeIso)}
                </div>
              </div>
              <StatusTag status={inc.status} />
            </button>
          ))}
        </div>
      </section>

      {/* Edit Queued Report Modal */}
      <Modal
        open={!!editingQueue}
        onClose={() => setEditingQueue(null)}
        eyebrow="IndexedDB Offline Edit"
        title={editingQueue?.localRef || 'Edit Queued Report'}
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <div>
            <FieldLabel required>Incident Title</FieldLabel>
            <input value={editTitle} onChange={(e) => setEditTitle(e.target.value)} className={inputCls} />
          </div>
          <div>
            <FieldLabel>Description</FieldLabel>
            <textarea
              rows={3}
              value={editDesc}
              onChange={(e) => setEditDesc(e.target.value)}
              className={inputCls}
            />
          </div>
          <div>
            <FieldLabel>Severity</FieldLabel>
            <select
              value={editSeverity}
              onChange={(e) => setEditSeverity(e.target.value as Severity)}
              className={inputCls}
            >
              <option value="low">Low</option>
              <option value="medium">Medium</option>
              <option value="high">High</option>
              <option value="critical">Critical</option>
            </select>
          </div>
          <div className="pt-4 hairline-t flex justify-end gap-2">
            <button onClick={() => setEditingQueue(null)} className={btnSecondary}>
              Cancel
            </button>
            <button onClick={saveEditQueue} className={btnAccent}>
              Save Changes
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
