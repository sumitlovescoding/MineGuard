import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useUi } from '../context/UiContext';
import {
  Head,
  useDesk,
  Table,
  Tag,
  Severity,
  Modal,
  Field,
  Pick,
  Photos,
  Empty,
  MineSelect,
  accent,
  primary,
  secondary,
  stamp,
  localTime,
  field,
} from '../components/Desk';
import type {
  Incident,
  CorrectiveAction,
  Inspection,
  InspectionChecklistItem,
  Severity as Level,
} from '../types/models';
import { fileToCompressedDataUrl, uid } from '../utils/format';
import { active } from '../services/metrics';

const levels = ['critical', 'high', 'medium', 'low'];
const stages = ['Open', 'Assigned', 'In Progress', 'Submitted for Approval', 'Resolved'];
function Detail({ i }: { i: Incident }) {
  const { site, zone } = useDesk();
  return (
    <div className="space-y-2 info bg-limestone p-4">
      <div className="buttons">
        <Severity severity={i.severity} />
        <Tag status={i.status} />
        <span className="caption">{i.category}</span>
      </div>
      <b className="block text-base">{i.title}</b>
      <p>{i.description}</p>
      <p>
        <b>Immediate response</b> · {i.immediateAction}
      </p>
      <p>
        {site(i.mineId)} / {zone(i.zoneId)} · {i.reportedByName} · {stamp(i.reportedAt)}
      </p>
      <div className="caption">
        {i.lat.toFixed(5)}, {i.lng.toFixed(5)} · {i.gpsSource.replace('_', ' ')} · {i.source}
      </div>
      <Photos items={i.attachments} />
    </div>
  );
}
function Assign({ i }: { i: Incident }) {
  const { s, cloud, assignCorrectiveAction } = useDesk(),
    { notify } = useUi(),
    navigate = useNavigate();
  const crew = s.users.filter(
    (p) =>
      (!cloud || (p.id === 'usr-mgr' && p.assignedMineId === i.mineId) || p.id === 'usr-so') &&
      ['mine_manager', 'safety_officer'].includes(p.role),
  );
  return (
    <form
      className="form"
      onSubmit={(e) => {
        e.preventDefault();
        const val = (k: string) => field(e.currentTarget, k);
        const dueDate = new Date(val('due')).toISOString();
        if (dueDate <= s.currentTimeIso || !val('title') || !val('description') || !val('department'))
          return notify(
            'Check assignment',
            'Use a future deadline and complete all required fields.',
            'error',
          );
        const a = assignCorrectiveAction({
          incidentId: i.id,
          mineId: i.mineId,
          zoneId: i.zoneId,
          title: val('title'),
          description: val('description'),
          instructions: val('instructions'),
          department: val('department'),
          assignedToUserId: val('owner'),
          priority: val('priority') as Level,
          dueDate,
        });
        notify('Action assigned', a.referenceCode + ' · ' + a.assignedToName, 'success');
        navigate('/actions?focus=' + a.id);
      }}
    >
      <h3 className="subhead col-span-full">Assign corrective action</h3>
      <Field wide label="Task title">
        <input name="title" required defaultValue={'Correct ' + i.category + ' finding'} />
      </Field>
      <Field label="Assigned personnel">
        <select
          name="owner"
          defaultValue={crew.find((c) => c.assignedMineId === i.mineId && c.role === 'mine_manager')?.id}
        >
          {crew.map((c) => (
            <option key={c.id} value={c.id}>
              {c.name} · {c.title}
            </option>
          ))}
        </select>
      </Field>
      <Field label="Department">
        <input required name="department" defaultValue="Site Operations" />
      </Field>
      <Field label="Deadline · local time">
        <input
          required
          name="due"
          type="datetime-local"
          defaultValue={localTime(new Date(Date.parse(s.currentTimeIso) + 86400000).toISOString())}
        />
      </Field>
      <Field label="Priority">
        <select name="priority" defaultValue={i.severity}>
          {levels.map((l) => (
            <option key={l}>{l}</option>
          ))}
        </select>
      </Field>
      <Field label="Corrective action description" wide>
        <textarea required name="description" placeholder="Describe the correction and how to verify it." />
      </Field>
      <Field label="Additional instructions" wide>
        <input name="instructions" />
      </Field>
      <button className={accent}>Assign action</button>
    </form>
  );
}
export function Incidents() {
  const {
    s,
    site,
    zone,
    focus,
    select,
    bar,
    match,
    test,
    assign,
    cloud,
    u,
    createIncident,
    deleteDraftIncident,
  } = useDesk();
  const [level, setLevel] = useState(''),
    [status, setStatus] = useState('');
  const { notify, confirm } = useUi();
  const list = s.incidents.filter(
    (i) =>
      !i.isDraft &&
      match(i) &&
      test(i.referenceCode, i.title, i.category, zone(i.zoneId), i.reportedByName) &&
      (!level || level === i.severity) &&
      (!status || i.status === status),
  );
  const i = s.incidents.find((x) => x.id === focus);
  const drafts = s.incidents.filter((x) => x.isDraft && x.reportedByUserId === u.id);
  return (
    <>
      <Head
        title="Incident management"
        sub={
          list.filter(active).length +
          ' active findings in this view · Select a report to inspect evidence and manage follow-up.'
        }
      />
      {drafts.map((d) => (
        <div key={d.id} className="panel buttons mb-3">
          <Tag status="Draft" />
          {d.title}
          <button
            className={primary}
            onClick={async () => {
              const { referenceCode, id, updatedAt, ...rest } = d;
              const res = await createIncident({ ...rest, isDraft: false, reportedAt: s.currentTimeIso });
              deleteDraftIncident(id);
              notify(res.queued ? 'Report queued' : 'Report submitted', d.title, 'success');
            }}
          >
            Submit draft
          </button>
          <button
            className={secondary}
            onClick={async () => {
              if (await confirm({ title: 'Discard draft?', message: d.title, danger: true }))
                deleteDraftIncident(d.id);
            }}
          >
            Discard
          </button>
        </div>
      ))}
      <div className="bar">
        {bar}
        <Pick label="All severities" items={levels} value={level} onChange={setLevel} />
        <Pick label="All statuses" items={[...stages, 'Closed']} value={status} onChange={setStatus} />
      </div>
      <Table
        rows={list}
        cols={[
          [
            'Incident',
            (i) => (
              <button className="link" onClick={() => select(i.id)}>
                <span className="caption block">{i.referenceCode}</span>
                {i.title}
              </button>
            ),
            (i) => i.title,
          ],
          [
            'Location',
            (i) => (
              <>
                {site(i.mineId)}
                <div className="caption">{zone(i.zoneId)}</div>
              </>
            ),
            (i) => site(i.mineId),
          ],
          ['Severity', (i) => <Severity severity={i.severity} />],
          ['Status', (i) => <Tag status={i.status} />, (i) => i.status],
          [
            'Reported',
            (i) => (
              <>
                {stamp(i.reportedAt)}
                <p className="caption">{i.reportedByName}</p>
              </>
            ),
            (i) => i.reportedAt,
          ],
          [
            'Review',
            (i) => (
              <button className={secondary} onClick={() => select(i.id)}>
                {assign &&
                (!cloud || cloud.isAdmin || i.mineId === u.assignedMineId) &&
                !i.linkedActionId &&
                active(i)
                  ? 'Assign'
                  : 'View'}
              </button>
            ),
          ],
        ]}
      />
      {i && (
        <Modal title={i.referenceCode} open onClose={() => select()} eyebrow="Field report">
          <div className="space-y-5">
            <Detail i={i} />
            {i.linkedActionId ? (
              <Link className={primary} to={'/actions?focus=' + i.linkedActionId}>
                View corrective action
              </Link>
            ) : assign && (!cloud || cloud.isAdmin || i.mineId === u.assignedMineId) && active(i) ? (
              <Assign i={i} />
            ) : null}
          </div>
        </Modal>
      )}
    </>
  );
}
function Work({ a, close }: { a: CorrectiveAction; close: () => void }) {
  const {
    s,
    u,
    review,
    cloud,
    site,
    zone,
    updateActionStatus,
    addActionEvidence,
    submitActionForApproval,
    reviewAction,
  } = useDesk();
  const { notify } = useUi();
  const [notes, write] = useState(a.resolutionNotes || ''),
    [pct, progress] = useState(a.progressPercent),
    [remarks, say] = useState(''),
    [busy, setBusy] = useState(false);
  const i = s.incidents.find((x) => x.id === a.incidentId);
  const canWork =
    (u.role === 'mine_manager' && (!cloud || u.assignedMineId === a.mineId)) ||
    (u.role === 'safety_officer' && a.assignedToUserId === u.id);
  function decide(d: 'approved' | 'rejected' | 'changes_requested') {
    if (!remarks.trim() && d !== 'approved')
      return notify('Reason required', 'Describe what needs attention.', 'error');
    reviewAction(a.id, d, remarks.trim() || 'Evidence accepted for closure.');
    notify(d === 'approved' ? 'Resolution approved' : 'Returned to manager', a.referenceCode, 'success');
    close();
  }
  return (
    <Modal open onClose={close} title={a.title} eyebrow={a.referenceCode + ' / ' + a.status}>
      <div className="space-y-4 info">
        <div className="buttons">
          <Severity severity={a.priority} />
          {a.overdue && <Tag status="Overdue" />}
          <b>
            {a.assignedToName} · {a.department}
          </b>
        </div>
        <p>
          {site(a.mineId)} / {zone(a.zoneId)} · Due {stamp(a.dueDate)} · {a.progressPercent}% complete
        </p>
        <p>{a.description}</p>
        {a.instructions && (
          <p>
            <b>Instructions</b> · {a.instructions}
          </p>
        )}
        {i && (
          <details>
            <summary className="link cursor-pointer">
              Linked report · {i.referenceCode} / {i.title}
            </summary>
            <Detail i={i} />
          </details>
        )}
        {a.approvalRemarks && (
          <p className="p-3 bg-ochre-light">
            {a.reviewedByName} · {a.approvalRemarks}
          </p>
        )}
        {a.resolutionNotes && (
          <p>
            <b>Resolution notes</b> · {a.resolutionNotes}
          </p>
        )}
        <Photos items={a.evidence} />
        {canWork && ['Open', 'Assigned'].includes(a.status) && (
          <button
            className={accent}
            onClick={() => {
              updateActionStatus(a.id, 'In Progress', { progressPercent: 25 });
              progress(25);
              notify('Work started', a.referenceCode, 'success');
            }}
          >
            Start work
          </button>
        )}
        {canWork && a.status === 'In Progress' && (
          <div className="form">
            <Field wide label={'Progress · ' + pct + '%'}>
              <input type="range" value={pct} onChange={(e) => progress(+e.target.value)} min="1" max="99" />
            </Field>
            <Field wide label="Resolution notes">
              <textarea value={notes} onChange={(e) => write(e.target.value)} />
            </Field>
            <Field wide label="Upload evidence photographs">
              <input
                type="file"
                accept="image/*"
                multiple
                onChange={async (e) => {
                  const files = Array.from(e.target.files || []);
                  setBusy(true);
                  try {
                    if (files.some((f) => !f.type.startsWith('image/') || f.size > 12000000)) throw Error();
                    for (const f of files)
                      addActionEvidence(a.id, {
                        id: uid('EVD'),
                        dataUrl: await fileToCompressedDataUrl(f),
                        mimeType: 'image/jpeg',
                        name: f.name,
                        capturedAt: s.currentTimeIso,
                      });
                  } catch {
                    notify('Upload failed', 'Choose another image', 'error');
                  } finally {
                    setBusy(false);
                  }
                }}
              />
            </Field>
            <button
              disabled={busy}
              className={secondary}
              onClick={() => {
                updateActionStatus(a.id, 'In Progress', { progressPercent: pct, resolutionNotes: notes });
                notify('Progress saved', pct + '%');
              }}
            >
              Save progress
            </button>
            <button
              disabled={busy}
              className={accent}
              onClick={() => {
                if (!notes.trim() || !a.evidence.length)
                  return notify(
                    'Evidence required',
                    'Add notes and a photograph before submitting.',
                    'warning',
                  );
                submitActionForApproval(a.id, notes);
                notify('Submitted for approval', a.referenceCode, 'success');
                close();
              }}
            >
              Submit for approval
            </button>
          </div>
        )}
        {review && a.status === 'Submitted for Approval' && (
          <div className="form">
            <Field wide label="Decision remarks · required for returns">
              <textarea value={remarks} onChange={(e) => say(e.target.value)} />
            </Field>
            <div className="buttons col-span-full">
              <button className={primary} onClick={() => decide('approved')}>
                Approve resolution
              </button>
              <button className={secondary} onClick={() => decide('changes_requested')}>
                Request evidence
              </button>
              <button className={accent} onClick={() => decide('rejected')}>
                Reject
              </button>
            </div>
          </div>
        )}
      </div>
    </Modal>
  );
}
export function Actions({ approvals = false }: { approvals?: boolean }) {
  const { s, u, site, bar, focus, select, params, change, match, test, assign, review } = useDesk();
  const mineOnly = params.has('mineOnly');
  const tasks = s.correctiveActions.filter(
    (a) =>
      match(a) &&
      (!mineOnly || a.assignedToUserId === u.id) &&
      test(a.title, a.referenceCode, a.assignedToName, a.department),
  );
  const open = s.incidents.filter(
    (i) => active(i) && !i.linkedActionId && match(i) && test(i.title, i.referenceCode),
  );
  const current = s.correctiveActions.find((a) => a.id === focus);
  const card = (a: CorrectiveAction) => (
    <button
      key={a.id}
      className="panel block w-full text-left hover:border-ember space-y-2 !p-3"
      onClick={() => select(a.id)}
    >
      <div className="caption">
        {a.referenceCode} / {site(a.mineId)}
      </div>
      <Severity severity={a.priority} />
      <b className="block text-sm">{a.title}</b>
      <div className="info">{a.assignedToName}</div>
      <div className="bg-limestone-200 h-1">
        <div className="h-full bg-ember" style={{ width: a.progressPercent + '%' }} />
      </div>
      <div className={'caption ' + (a.overdue ? '!text-critical' : '')}>
        {a.overdue ? 'Escalated' : a.status === 'Resolved' ? 'Closed' : 'Due'} ·{' '}
        {stamp(a.resolvedAt || a.dueDate)}
      </div>
    </button>
  );
  return (
    <>
      <Head
        title={approvals ? 'Approvals & escalations' : 'Corrective actions'}
        sub={
          approvals
            ? review
              ? 'Review evidence and record a decision.'
              : 'Decisions are available to Corporate Admin and Regulator.'
            : 'Select an item to see its linked report, deadline and evidence.'
        }
      >
        {assign && !approvals && (
          <Link to="/incidents" className={accent}>
            Assign from incident
          </Link>
        )}
      </Head>
      <div className="bar">
        {bar}
        {!approvals && (
          <button
            className={mineOnly ? primary : secondary}
            onClick={() => change('mineOnly', mineOnly ? '' : '1')}
          >
            {mineOnly ? 'Show all tasks' : 'My tasks'}
          </button>
        )}
      </div>
      {approvals ? (
        <div className="grid md:grid-cols-2 gap-5">
          {['Awaiting decision', 'Escalated'].map((t, n) => {
            const rows = tasks.filter((a) =>
              n ? a.overdue && a.status !== 'Resolved' : a.status === 'Submitted for Approval',
            );
            return (
              <section key={t} className="space-y-3">
                <h2 className="subhead">
                  {t} / {rows.length}
                </h2>
                {rows.map(card)}
                {!rows.length && <Empty>Queue clear</Empty>}
              </section>
            );
          })}
        </div>
      ) : (
        <div className="grid gap-3 sm:grid-cols-2 xl:grid-cols-5">
          {stages.map((st, j) => {
            const rows = tasks.filter((a) => a.status === st);
            const incoming = j === 0 && !mineOnly ? open : [];
            return (
              <section key={st} className="min-w-0 space-y-3">
                <div className="caption border-t-2 border-carbon py-3 flex justify-between">
                  {st}
                  <b>{rows.length + incoming.length}</b>
                </div>
                {incoming.map((i) => (
                  <Link
                    to={'/incidents?focus=' + i.id}
                    key={i.id}
                    className="panel block space-y-2 !p-3 border-l-4 border-l-ember"
                  >
                    <div className="caption">{i.referenceCode}</div>
                    <Severity severity={i.severity} />
                    <b className="block text-sm">{i.title}</b>
                    <div className="link">{assign ? 'Assign action →' : 'View finding →'}</div>
                  </Link>
                ))}
                {rows.map(card)}
                {!rows.length && !incoming.length && (
                  <p className="caption p-4 border border-dashed border-carbon/25">No items</p>
                )}
              </section>
            );
          })}
        </div>
      )}
      {current && <Work key={current.id} a={current} close={() => select()} />}
    </>
  );
}
const checks = ['PPE and induction', 'Machine safeguards', 'Dust and drainage', 'Permit register'];
export function Inspections() {
  const { s, u, site, zone, match, test, bar, focus, select, createInspection, mine } = useDesk(),
    { notify } = useUi();
  const [siteId, set] = useState(mine || u.assignedMineId || s.mines[0].id);
  const [coords, gps] = useState<number[]>([]);
  const r = s.inspections.find((x) => x.id === focus);
  return (
    <>
      <Head title="Field inspections" sub="Shift observations and inspection history.">
        {u.role !== 'regulator' && (
          <button
            className={accent}
            onClick={() => {
              gps([]);
              select('new');
            }}
          >
            New inspection
          </button>
        )}
      </Head>
      <div className="bar">{bar}</div>
      <Table
        rows={s.inspections.filter(
          (i) => match(i) && test(i.referenceCode, i.type, i.inspectorName, i.summary),
        )}
        cols={[
          [
            'Inspection',
            (i) => (
              <button className="link" onClick={() => select(i.id)}>
                {i.type}
                <div className="caption">{i.referenceCode}</div>
              </button>
            ),
            (i) => i.type,
          ],
          ['Mine', (i) => site(i.mineId), (i) => i.mineId],
          ['Inspector', (i) => i.inspectorName],
          ['Date', (i) => stamp(i.completedDate || i.scheduledDate), (i) => i.scheduledDate],
          ['Score', (i) => i.score + '%', (i) => i.score],
          ['Status', (i) => <Tag status={i.status} />],
        ]}
      />
      {r && (
        <Modal open title={r.referenceCode} eyebrow={zone(r.zoneId)} onClose={() => select()}>
          <div className="space-y-3 info">
            <p>{r.summary}</p>
            <div className="caption">
              {r.inspectorName} · {r.lat ?? '—'}, {r.lng ?? '—'}
            </div>
            {r.checklist.map((c) => (
              <p key={c.id}>
                <Tag status={c.status} /> {c.label} {c.notes}
              </p>
            ))}
          </div>
        </Modal>
      )}
      {u.role !== 'regulator' && focus === 'new' && (
        <Modal
          open
          title="New inspection"
          onClose={() => select()}
          eyebrow={u.name + ' / ' + stamp(s.currentTimeIso)}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const v = (k: string) => field(e.currentTarget, k);
              const z = s.zones.find((z) => z.id === v('zone'))!;
              const checklist = checks.map((label, j): InspectionChecklistItem => ({
                id: uid('CK'),
                label,
                category: (['Safety', 'Equipment', 'Environmental', 'Documentation'] as const)[j],
                status: v('c' + j) as InspectionChecklistItem['status'],
              }));
              const findingsCount = checklist.filter((c) => c.status !== 'Pass').length;
              const item = createInspection({
                mineId: siteId,
                zoneId: z.id,
                inspectorId: u.id,
                inspectorName: u.name,
                type: v('type') as Inspection['type'],
                scheduledDate: s.currentTimeIso,
                completedDate: s.currentTimeIso,
                status: findingsCount ? 'Flagged' : 'Completed',
                score: 100 - findingsCount * 25,
                findingsCount,
                checklist,
                summary: v('summary'),
                lat: coords[0] ?? z.lat,
                lng: coords[1] ?? z.lng,
              });
              notify('Inspection recorded', item.referenceCode, 'success');
              select();
            }}
          >
            <Field label="Mine">
              <MineSelect value={siteId} onChange={set} />
            </Field>
            <Field label="Zone">
              <select name="zone">
                {s.zones
                  .filter((z) => z.mineId === siteId)
                  .map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
              </select>
            </Field>
            <Field label="Inspection type">
              <select name="type">
                {['Daily Shift', 'Weekly Statutory', 'DGMS Readiness', 'Environmental', 'Equipment'].map(
                  (t) => (
                    <option key={t}>{t}</option>
                  ),
                )}
              </select>
            </Field>
            <button
              type="button"
              className={secondary}
              onClick={() => {
                const fail = () => notify('Using zone coordinates', 'GPS unavailable.', 'warning');
                if (!navigator.geolocation) return fail();
                navigator.geolocation.getCurrentPosition(
                  (p) => gps([p.coords.latitude, p.coords.longitude]),
                  fail,
                  { timeout: 6000 },
                );
              }}
            >
              {coords.length ? coords.map((x) => x.toFixed(4)).join(', ') : 'Capture GPS or use zone'}
            </button>
            {checks.map((c, j) => (
              <Field key={c} label={c}>
                <select required name={'c' + j} defaultValue="">
                  <option value="">Select finding</option>
                  <option>Pass</option>
                  <option>Observation</option>
                  <option>Fail</option>
                </select>
              </Field>
            ))}
            <Field wide label="Observations">
              <textarea name="summary" required />
            </Field>
            <button className={accent}>Record inspection</button>
          </form>
        </Modal>
      )}
    </>
  );
}
