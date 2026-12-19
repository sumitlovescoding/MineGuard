import { useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { CheckCircle2, FileWarning, History, MessageSquareWarning, XCircle } from 'lucide-react';
import {
  FieldLabel,
  Modal,
  PageHeader,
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
import type { CorrectiveAction } from '../types/models';
import { formatDateTime, formatShortDate } from '../utils/format';

export function RegulatorDashboardPage() {
  const { state, metrics, reviewAction } = useApp();
  const { notify } = useUi();
  const navigate = useNavigate();

  const [reviewing, setReviewing] = useState<{
    action: CorrectiveAction;
    mode: 'approved' | 'rejected' | 'changes_requested';
  } | null>(null);
  const [remarks, setRemarks] = useState('');

  const awaiting = state.correctiveActions.filter((a) => a.status === 'Submitted for Approval');
  const nonCompliant = state.complianceRecords.filter(
    (c) => c.status === 'Non-Compliant' || c.status === 'Expired',
  );

  const handleConfirmReview = () => {
    if (!reviewing) return;
    if (!remarks.trim()) {
      notify('Remarks Required', 'Record official review remarks for the audit log.', 'error');
      return;
    }
    reviewAction(reviewing.action.id, reviewing.mode, remarks.trim());
    notify(
      reviewing.mode === 'approved'
        ? `Approved · ${reviewing.action.referenceCode}`
        : reviewing.mode === 'rejected'
          ? `Rejected · ${reviewing.action.referenceCode}`
          : `Evidence Requested · ${reviewing.action.referenceCode}`,
      'Linked incident status, metrics, and audit trail updated.',
      reviewing.mode === 'approved' ? 'success' : 'warning',
    );
    setReviewing(null);
    setRemarks('');
  };

  return (
    <div className="space-y-6">
      <PageHeader
        index="DGMS"
        eyebrow="Independent Statutory Oversight"
        title="Regulator & Auditor Desk"
        subtitle="Inspect submitted corrective action evidence, approve or reject statutory closures, examine non-compliant filings, and trace workflow audit entries."
        actions={
          <button onClick={() => navigate('/audit')} className={btnPrimary}>
            <History className="w-3.5 h-3.5" /> Full Audit Trail
          </button>
        }
      />

      <div className="grid grid-cols-2 lg:grid-cols-4 bg-paper border border-carbon/15 divide-y lg:divide-y-0 lg:divide-x divide-carbon/15">
        <div className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600">
            Portfolio Compliance
          </div>
          <div className="font-display text-5xl font-bold text-carbon mt-1 tabular-nums">
            {metrics.complianceRate}%
          </div>
        </div>
        <div className="p-5 border-l border-carbon/15 lg:border-l-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600">
            Awaiting Verification
          </div>
          <div className="font-display text-5xl font-bold text-ember mt-1 tabular-nums">
            {awaiting.length}
          </div>
        </div>
        <div className="p-5">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600">
            Non-Compliant / Expired
          </div>
          <div className="font-display text-5xl font-bold text-critical mt-1 tabular-nums">
            {nonCompliant.length}
          </div>
        </div>
        <div className="p-5 border-l border-carbon/15 lg:border-l-0">
          <div className="font-mono text-[10px] uppercase tracking-[0.14em] text-limestone-600">
            Audit Events Logged
          </div>
          <div className="font-display text-5xl font-bold text-carbon mt-1 tabular-nums">
            {state.auditLogs.length}
          </div>
        </div>
      </div>

      {/* Verification Queue */}
      <section className="bg-paper border border-carbon/15">
        <div className="px-6 py-4 hairline-b flex items-center justify-between">
          <div>
            <SectionEyebrow index="01">Evidence verification</SectionEyebrow>
            <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-carbon mt-1">
              Resolutions Awaiting Sign-Off
            </h2>
          </div>
          <button onClick={() => navigate('/approvals')} className={btnSecondary}>
            Open Escalations
          </button>
        </div>
        {awaiting.length === 0 ? (
          <div className="p-8 text-sm text-limestone-600">
            No corrective actions currently awaiting verification. Have a Mine Manager submit evidence to test
            this step.
          </div>
        ) : (
          <div className="divide-y divide-carbon/15">
            {awaiting.map((act) => {
              const mine = state.mines.find((m) => m.id === act.mineId);
              return (
                <div key={act.id} className="p-6 space-y-4">
                  <div className="flex flex-wrap items-start justify-between gap-3">
                    <div>
                      <div className="flex flex-wrap items-center gap-2 mb-1">
                        <span className="font-mono text-xs font-semibold text-ember">
                          {act.referenceCode}
                        </span>
                        <SeverityPill severity={act.priority} />
                        <StatusTag status={act.status} />
                      </div>
                      <h3 className="text-lg font-bold text-carbon">{act.title}</h3>
                      <button className="link" onClick={() => navigate('/approvals?focus=' + act.id)}>
                        View linked report and evidence →
                      </button>
                      <p className="font-mono text-[10px] text-limestone-600 mt-1">
                        {mine?.name} · Submitted by {act.assignedToName} · Due {formatShortDate(act.dueDate)}
                      </p>
                    </div>
                  </div>

                  <div className="bg-limestone-50 border border-carbon/15 p-4 text-sm text-carbon/85">
                    <div className="font-mono text-[10px] uppercase tracking-wider text-limestone-600 mb-1">
                      Submitted Resolution Notes
                    </div>
                    {act.resolutionNotes || 'No written notes attached.'}
                  </div>

                  {act.evidence.length > 0 && (
                    <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
                      {act.evidence.map((ev) => (
                        <div key={ev.id} className="border border-carbon/15 bg-paper">
                          {ev.mimeType.startsWith('image/') && (
                            <img src={ev.dataUrl} alt={ev.name} className="w-full h-24 object-cover" />
                          )}
                          <div className="px-2 py-1 font-mono text-[10px] truncate">{ev.name}</div>
                        </div>
                      ))}
                    </div>
                  )}

                  <div className="flex flex-wrap gap-2 pt-2">
                    <button
                      onClick={() => {
                        setReviewing({ action: act, mode: 'approved' });
                        setRemarks(
                          'Verified submitted evidence meets statutory corrective criteria. Approved for closure.',
                        );
                      }}
                      className="inline-flex items-center gap-1.5 bg-forest text-paper px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-forest-dark transition-colors"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" /> Approve &amp; Close
                    </button>
                    <button
                      onClick={() => {
                        setReviewing({ action: act, mode: 'changes_requested' });
                        setRemarks('');
                      }}
                      className={btnSecondary}
                    >
                      <MessageSquareWarning className="w-3.5 h-3.5 text-ochre" /> Request More Evidence
                    </button>
                    <button
                      onClick={() => {
                        setReviewing({ action: act, mode: 'rejected' });
                        setRemarks('');
                      }}
                      className="inline-flex items-center gap-1.5 bg-critical text-paper px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-critical-dark transition-colors"
                    >
                      <XCircle className="w-3.5 h-3.5" /> Reject Resolution
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        )}
      </section>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Non-Compliant Findings */}
        <section className="bg-paper border border-carbon/15">
          <div className="px-5 py-4 hairline-b flex items-center justify-between">
            <SectionEyebrow index="02">Statutory Exceptions</SectionEyebrow>
            <FileWarning className="w-4 h-4 text-critical" />
          </div>
          <div className="divide-y divide-carbon/10">
            {nonCompliant.map((c) => (
              <div key={c.id} className="p-4 flex items-start justify-between gap-3">
                <div>
                  <div className="font-mono text-[10px] text-critical font-semibold">{c.statute}</div>
                  <button className="link" onClick={() => navigate('/compliance?focus=' + c.id)}>
                    {c.title} ↗
                  </button>
                  <div className="text-xs text-limestone-600 mt-0.5">
                    {c.remarks || `Due ${formatShortDate(c.dueDate)}`}
                  </div>
                </div>
                <StatusTag status={c.status} />
              </div>
            ))}
          </div>
        </section>

        {/* Recent Audit Trail */}
        <section className="bg-paper border border-carbon/15">
          <div className="px-5 py-4 hairline-b flex items-center justify-between">
            <SectionEyebrow index="03">Prototype Log Preview</SectionEyebrow>
            <button
              onClick={() => navigate('/audit')}
              className="font-mono text-[10px] uppercase text-ember hover:underline"
            >
              Explore →
            </button>
          </div>
          <div className="divide-y divide-carbon/10">
            {state.auditLogs.slice(0, 6).map((a) => (
              <div key={a.id} className="p-4">
                <div className="flex items-center justify-between font-mono text-[10px]">
                  <span className="text-ember font-semibold">{a.action}</span>
                  <span className="text-limestone-500">{formatDateTime(a.timestamp)}</span>
                </div>
                <div className="text-xs font-medium text-carbon mt-1">{a.details}</div>
                <div className="font-mono text-[9px] text-limestone-600 mt-0.5">
                  Actor: {a.actorName} ({a.actorRole})
                </div>
              </div>
            ))}
          </div>
        </section>
      </div>

      <Modal
        open={!!reviewing}
        onClose={() => setReviewing(null)}
        eyebrow="Regulatory Verification Decision"
        title={
          reviewing?.mode === 'approved'
            ? `Approve ${reviewing.action.referenceCode}`
            : reviewing?.mode === 'rejected'
              ? `Reject ${reviewing.action.referenceCode}`
              : `Request Evidence · ${reviewing?.action.referenceCode}`
        }
        maxWidth="max-w-lg"
      >
        <div className="space-y-4">
          <FieldLabel required>Official Audit Remarks</FieldLabel>
          <textarea
            rows={4}
            value={remarks}
            onChange={(e) => setRemarks(e.target.value)}
            placeholder="Enter statutory justification or required additional proof..."
            className={inputCls}
          />
          <div className="pt-4 hairline-t flex justify-end gap-2">
            <button onClick={() => setReviewing(null)} className={btnSecondary}>
              Cancel
            </button>
            <button
              onClick={handleConfirmReview}
              className={
                reviewing?.mode === 'approved'
                  ? 'bg-forest text-paper px-4 py-2 text-xs font-semibold uppercase tracking-wider hover:bg-forest-dark'
                  : btnAccent
              }
            >
              Confirm Decision
            </button>
          </div>
        </div>
      </Modal>
    </div>
  );
}
