import { rate } from '../services/metrics';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, ClipboardCheck, MapPin, Play, Plus, Send, Upload } from 'lucide-react';
import {
  Modal,
  SectionEyebrow,
  SeverityPill,
  StatusTag,
  btnAccent,
  btnPrimary,
  btnSecondary,
  inputCls,
  FieldLabel,
} from '../components/EditorialPrimitives';
import { GisMap } from '../components/GisMap';
import { useApp } from '../context/AppContext';
import { useUi } from '../context/UiContext';
import type { CorrectiveAction, MediaAttachment } from '../types/models';
import { fileToCompressedDataUrl, formatRelative, formatShortDate, uid } from '../utils/format';

export function MineManagerPage({ onOpenReportModal }: { onOpenReportModal: () => void }) {
  const { state, currentUser, updateActionStatus, submitActionForApproval } = useApp();
  const { notify } = useUi();
  const navigate = useNavigate();

  const mineId = currentUser?.assignedMineId || state.mines[0].id;
  const mine = state.mines.find((m) => m.id === mineId) || state.mines[0];
  const mineZones = useMemo(() => state.zones.filter((z) => z.mineId === mine.id), [state.zones, mine.id]);
  const mineIncidents = useMemo(
    () => state.incidents.filter((i) => !i.isDraft && i.mineId === mine.id),
    [state.incidents, mine.id],
  );
  const mineActions = useMemo(
    () => state.correctiveActions.filter((a) => a.mineId === mine.id),
    [state.correctiveActions, mine.id],
  );

  const [submittingAction, setSubmittingAction] = useState<CorrectiveAction | null>(null);
  const [resolutionNotes, setResolutionNotes] = useState('');
  const [evidenceFiles, setEvidenceFiles] = useState<MediaAttachment[]>([]);

  const handleEvidenceUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const files = e.target.files;
    if (!files) return;
    if (
      evidenceFiles.length + files.length > 6 ||
      Array.from(files).some((file) => !file.type.startsWith('image/') || file.size > 12000000)
    )
      return notify('Select smaller photos', 'Choose up to six images, each under 12 MB.', 'warning');
    const list: MediaAttachment[] = [];
    try {
      for (const file of Array.from(files)) {
        const dataUrl = await fileToCompressedDataUrl(file);
        list.push({
          id: uid('EVD'),
          name: file.name,
          mimeType: file.type,
          dataUrl,
          capturedAt: state.currentTimeIso,
        });
      }
      if ([...evidenceFiles, ...list].reduce((n, f) => n + f.dataUrl.length, 0) > 5500000)
        return notify('Upload limit', 'Choose fewer photos.', 'warning');
      setEvidenceFiles((prev) => [...prev, ...list]);
    } catch {
      notify('Upload failed', 'Select a valid image.', 'error');
    }
    e.target.value = '';
  };

  const handleSubmitEvidence = () => {
    if (!submittingAction) return;
    if (!evidenceFiles.length && !submittingAction.evidence.length)
      return notify('Attach a photo', 'Select resolution evidence before submission.', 'warning');
    if (!resolutionNotes.trim()) {
      notify('Notes Required', 'Provide resolution notes before submitting for approval.', 'error');
      return;
    }
    submitActionForApproval(submittingAction.id, resolutionNotes.trim(), evidenceFiles);
    notify(
      `Submitted · ${submittingAction.referenceCode}`,
      'Routed to Corporate Admin & Regulator for evidence verification.',
      'success',
    );
    setSubmittingAction(null);
    setResolutionNotes('');
    setEvidenceFiles([]);
  };

  const openActions = mineActions.filter((a) => a.status !== 'Resolved');
  const overdueCount = openActions.filter((a) => a.overdue).length;
  const openIncidentsCount = mineIncidents.filter(
    (i) => i.status !== 'Closed' && i.status !== 'Resolved',
  ).length;

  return (
    <div className="space-y-6">
      {/* Site masthead */}
      <section className="relative overflow-hidden bg-carbon text-paper border border-carbon/20">
        <img
          src={mine.heroImage}
          alt={mine.name}
          className="absolute inset-0 w-full h-full object-cover opacity-35"
        />
        <div
          className="relative z-10 p-6 sm:p-8 flex flex-col lg:flex-row lg:items-end lg:justify-between gap-6"
          style={{ background: 'linear-gradient(90deg, rgba(18,19,17,0.86) 0%, rgba(18,19,17,0.45) 100%)' }}
        >
          <div>
            <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-ember mb-2">
              Colliery Operations Desk · {mine.code}
            </div>
            <h1 className="font-display text-4xl sm:text-6xl font-bold uppercase leading-[0.9] tracking-tight">
              {mine.name}
            </h1>
            <p className="text-sm text-limestone-200 mt-2 max-w-xl">
              {mine.region}, {mine.state} · {mine.type} · Next Statutory Audit:{' '}
              {formatShortDate(mine.nextStatutoryAuditDate)}
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            <button onClick={onOpenReportModal} className={btnAccent}>
              <Plus className="w-3.5 h-3.5" /> Report Site Incident
            </button>
            <button
              onClick={() => navigate('/actions')}
              className="px-4 py-2 border border-white/25 text-paper text-xs font-semibold uppercase tracking-wider hover:bg-white/10 transition-colors"
            >
              Open Task Board
            </button>
          </div>
        </div>
      </section>

      {/* Site Metrics */}
      <div className="grid grid-cols-2 lg:grid-cols-4 bg-paper border border-carbon/15 divide-y lg:divide-y-0 lg:divide-x divide-carbon/15">
        <div className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600">
            Site compliance
          </div>
          <div className="font-display text-5xl font-bold text-carbon mt-1 tabular-nums">
            <button onClick={() => navigate('/compliance')}>
              {rate(state, mine.id)}
              <span className="text-2xl text-ember">%</span>
            </button>
          </div>
        </div>
        <div className="p-5 border-l border-carbon/15 lg:border-l-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600">
            Active Incidents
          </div>
          <div className="font-display text-5xl font-bold text-ember mt-1 tabular-nums">
            {openIncidentsCount}
          </div>
        </div>
        <div className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600">
            Open CAPA Tasks
          </div>
          <div className="font-display text-5xl font-bold text-carbon mt-1 tabular-nums">
            {openActions.length}
          </div>
        </div>
        <div className="p-5 border-l border-carbon/15 lg:border-l-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600">
            Overdue Escalations
          </div>
          <div className="font-display text-5xl font-bold text-critical mt-1 tabular-nums">
            {overdueCount}
          </div>
        </div>
      </div>

      {/* Main Split: Action Execution Queue + Site Map */}
      <div className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        <div className="xl:col-span-7 bg-paper border border-carbon/15">
          <div className="px-5 py-4 hairline-b flex items-center justify-between">
            <div>
              <SectionEyebrow index="01">Execution queue</SectionEyebrow>
              <h2 className="font-display text-2xl font-bold uppercase text-carbon mt-1">
                Assigned Corrective Actions
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase text-limestone-600">
              {mineActions.length} total
            </span>
          </div>
          <div className="divide-y divide-carbon/10">
            {mineActions.length === 0 ? (
              <div className="p-8 text-sm text-limestone-600">
                No corrective actions assigned to {mine.name}.
              </div>
            ) : (
              mineActions.map((act) => (
                <div key={act.id} className="p-5 space-y-3 hover:bg-limestone-50/70 transition-colors">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <span className="font-mono text-[10px] font-semibold text-ember">
                        {act.referenceCode}
                      </span>
                      <SeverityPill severity={act.priority} />
                      <StatusTag status={act.overdue && act.status !== 'Resolved' ? 'Overdue' : act.status} />
                    </div>
                    <span className="font-mono text-[10px] text-limestone-600">
                      Due {formatShortDate(act.dueDate)}
                    </span>
                  </div>
                  <div>
                    <button className="link" onClick={() => navigate('/actions?focus=' + act.id)}>
                      {act.title} ↗
                    </button>
                    <p className="text-xs text-carbon/70 mt-1">{act.description}</p>
                    {act.approvalRemarks && (
                      <div className="mt-2 p-2.5 bg-ochre-light border border-ochre/30 text-xs text-carbon">
                        <strong className="font-mono text-[10px] uppercase tracking-wider">
                          Reviewer Note:{' '}
                        </strong>
                        {act.approvalRemarks}
                      </div>
                    )}
                  </div>
                  <div className="flex items-center gap-3">
                    <div className="flex-1 h-1.5 bg-limestone-200 overflow-hidden">
                      <div
                        className="h-full bg-ember transition-all"
                        style={{ width: `${act.progressPercent}%` }}
                      />
                    </div>
                    <span className="font-mono text-[10px] font-semibold tabular-nums">
                      {act.progressPercent}%
                    </span>
                  </div>
                  <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
                    <span className="font-mono text-[10px] text-limestone-600">
                      Owner: {act.assignedToName} · {act.department}
                    </span>
                    <div className="flex flex-wrap gap-2">
                      {act.status === 'In Progress' && (
                        <button className={btnSecondary} onClick={() => navigate('/actions?focus=' + act.id)}>
                          Update progress
                        </button>
                      )}
                      {(act.status === 'Assigned' || act.status === 'Open') && (
                        <button
                          onClick={() => {
                            updateActionStatus(act.id, 'In Progress', { progressPercent: 40 });
                            notify('Work Started', `${act.referenceCode} moved to In Progress.`, 'info');
                          }}
                          className={btnSecondary}
                        >
                          <Play className="w-3 h-3" /> Start Work
                        </button>
                      )}
                      {act.status === 'In Progress' && (
                        <button
                          onClick={() => {
                            setSubmittingAction(act);
                            setResolutionNotes(act.resolutionNotes || '');
                            setEvidenceFiles([]);
                          }}
                          className={btnPrimary}
                        >
                          <Send className="w-3 h-3" /> Upload Evidence &amp; Submit
                        </button>
                      )}
                      {act.status === 'Submitted for Approval' && (
                        <span className="font-mono text-[10px] uppercase text-ochre flex items-center gap-1">
                          <ClipboardCheck className="w-3.5 h-3.5" /> Awaiting Regulator Review
                        </span>
                      )}
                      {act.status === 'Resolved' && (
                        <span className="font-mono text-[10px] uppercase text-forest-dark flex items-center gap-1">
                          <CheckCircle2 className="w-3.5 h-3.5" /> Approved &amp; Closed
                        </span>
                      )}
                    </div>
                  </div>
                </div>
              ))
            )}
          </div>
        </div>

        <div className="xl:col-span-5 space-y-6">
          <div className="bg-paper border border-carbon/15">
            <div className="px-5 py-4 hairline-b">
              <SectionEyebrow index="02">Site Perimeter</SectionEyebrow>
              <h2 className="font-display text-2xl font-bold uppercase text-carbon mt-1">
                {mine.code} Zone Telemetry
              </h2>
            </div>
            <GisMap
              mines={[mine]}
              zones={mineZones}
              incidents={mineIncidents}
              selectedMineId={mine.id}
              heightClass="h-[290px]"
              onSelectIncident={(id) => navigate(`/incidents?focus=${id}`)}
            />
          </div>

          <div className="bg-paper border border-carbon/15">
            <div className="px-5 py-4 hairline-b flex items-center justify-between">
              <div>
                <SectionEyebrow index="03">Site Incidents</SectionEyebrow>
                <h2 className="font-display text-2xl font-bold uppercase text-carbon mt-1">Latest Reports</h2>
              </div>
              <button
                onClick={() => navigate('/incidents')}
                className="font-mono text-[10px] uppercase text-ember hover:underline"
              >
                All →
              </button>
            </div>
            <div className="divide-y divide-carbon/10">
              {mineIncidents.slice(0, 5).map((inc) => (
                <button
                  key={inc.id}
                  onClick={() => navigate(`/incidents?focus=${inc.id}`)}
                  className="w-full text-left px-5 py-3 hover:bg-limestone-50 flex items-start justify-between gap-2"
                >
                  <div className="min-w-0">
                    <div className="font-mono text-[10px] text-ember font-semibold">{inc.referenceCode}</div>
                    <div className="text-xs font-bold text-carbon truncate">{inc.title}</div>
                    <div className="font-mono text-[9px] text-limestone-500 mt-0.5 flex items-center gap-1">
                      <MapPin className="w-3 h-3" /> {formatRelative(inc.reportedAt, state.currentTimeIso)}
                    </div>
                  </div>
                  <StatusTag status={inc.status} />
                </button>
              ))}
            </div>
          </div>
        </div>
      </div>

      {/* Submit Resolution Evidence Modal */}
      <Modal
        open={!!submittingAction}
        onClose={() => setSubmittingAction(null)}
        eyebrow="Resolution evidence"
        title={submittingAction?.referenceCode || 'Submit Evidence'}
        maxWidth="max-w-xl"
      >
        {submittingAction && (
          <div className="space-y-4">
            <div className="p-3 bg-limestone-100 border border-carbon/15 text-xs">
              <div className="font-bold text-carbon">{submittingAction.title}</div>
              <div className="text-limestone-600 mt-1">{submittingAction.instructions}</div>
            </div>
            <div>
              <FieldLabel required>Resolution Notes</FieldLabel>
              <textarea
                rows={4}
                value={resolutionNotes}
                onChange={(e) => setResolutionNotes(e.target.value)}
                placeholder="Document corrective repairs completed, safety verification checks, and supervising engineer sign-off..."
                className={inputCls}
              />
            </div>
            <div>
              <FieldLabel>Upload Verification Evidence (Photos / Certificates)</FieldLabel>
              <label className="flex items-center justify-center gap-2 border border-dashed border-carbon/30 bg-limestone-50 py-5 cursor-pointer hover:border-ember transition-colors text-xs font-mono uppercase text-carbon/75">
                <Upload className="w-4 h-4 text-ember" />
                <span>Attach Photo or Document ({evidenceFiles.length} added)</span>
                <input
                  type="file"
                  multiple
                  accept="image/*,.pdf"
                  onChange={handleEvidenceUpload}
                  className="hidden"
                />
              </label>
              {evidenceFiles.length > 0 && (
                <div className="mt-2 grid grid-cols-3 gap-2">
                  {evidenceFiles.map((f) => (
                    <div key={f.id} className="border border-carbon/15 p-1 bg-paper">
                      {f.mimeType.startsWith('image/') && (
                        <img src={f.dataUrl} alt={f.name} className="w-full h-16 object-cover mb-1" />
                      )}
                      <div className="font-mono text-[9px] truncate">{f.name}</div>
                    </div>
                  ))}
                </div>
              )}
            </div>
            <div className="pt-4 hairline-t flex justify-end gap-2">
              <button onClick={() => setSubmittingAction(null)} className={btnSecondary}>
                Cancel
              </button>
              <button onClick={handleSubmitEvidence} className={btnAccent}>
                <Send className="w-3.5 h-3.5" /> Submit for Approval
              </button>
            </div>
          </div>
        )}
      </Modal>
    </div>
  );
}
