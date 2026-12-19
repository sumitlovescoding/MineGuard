import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  useDesk,
  Head,
  Table,
  Tag,
  Pick,
  Field,
  MineSelect,
  Modal,
  primary,
  secondary,
  accent,
  short,
  stamp,
  field,
  dateVal,
} from '../components/Desk';
import { useUi } from '../context/UiContext';
import { downloadCsvFile, fileToCompressedDataUrl } from '../utils/format';
import type { ComplianceRecord, Worker, Contractor, AttendanceRecord } from '../types/models';
import { createWorker, OEM } from 'tesseract.js';
const categories = ['Safety', 'Environmental', 'Labour'];
const statuses = ['Compliant', 'Non-Compliant', 'Due Soon', 'Expired', 'Pending Review'];
type Upload = { name: string; url: string; type: string; size: number };
function Filing({ r, scan, done }: { r?: ComplianceRecord; scan?: boolean; done: (id: string) => void }) {
  const { s, u, mine, addDocument, addComplianceRecord, updateComplianceRecord } = useDesk();
  const { notify } = useUi(),
    [id, set] = useState(r?.mineId || mine || u.assignedMineId || s.mines[0].id);
  const [file, attach] = useState<Upload>(),
    [text, edit] = useState(''),
    [progress, msg] = useState(''),
    [busy, lock] = useState(false),
    [ocr, recognised] = useState(false);
  async function extract() {
    if (!file) return;
    lock(true);
    msg('Starting English OCR…');
    let worker: Awaited<ReturnType<typeof createWorker>> | undefined;
    try {
      worker = await createWorker('eng', OEM.LSTM_ONLY, {
        workerPath: '/ocr/worker.min.js',
        corePath: '/ocr/tesseract-core-lstm.wasm.js',
        langPath: location.origin + '/ocr',
        workerBlobURL: false,
        logger: (x) => msg(x.status + ' · ' + Math.round(100 * (x.progress || 0)) + '%'),
        errorHandler: () => msg('OCR could not load. Enter text manually.'),
      });
      const result = await worker.recognize(file.url);
      const raw = result.data.text.trim();
      if (!raw) throw Error('No readable text');
      edit(raw);
      recognised(true);
      msg('Extraction complete · check the text before filing.');
    } catch {
      msg('No text extracted. Try a sharper image or type the contents below.');
    } finally {
      await worker?.terminate();
      lock(false);
    }
  }
  return (
    <form
      className={'form ' + (scan ? 'lg:!grid-cols-2' : '!grid-cols-1')}
      onSubmit={(e) => {
        e.preventDefault();
        const v = (k: string) => field(e.currentTarget, k);
        if (!v('title') || !v('owner') || !v('statute') || (scan && (!file || !text.trim())))
          return notify('Incomplete filing', 'Fill the required fields and check document text.', 'warning');
        const docs = [...(r?.documentIds || [])];
        if (file)
          docs.push(
            addDocument({
              mineId: id,
              title: v('title'),
              category: scan ? 'OCR Scan' : 'Statutory Permit',
              fileName: file.name,
              mimeType: file.type,
              uploadedBy: u.name,
              sizeLabel: Math.ceil(file.size / 1024) + ' KB',
              verificationStatus: 'Pending',
              dataUrl: file.url,
              extractedText: text,
            }).id,
          );
        const entry: Omit<ComplianceRecord, 'id' | 'referenceCode'> = {
          title: v('title'),
          category: v('category') as ComplianceRecord['category'],
          statute: v('statute'),
          description: v('description'),
          responsibleOfficer: v('owner'),
          dueDate: v('due'),
          mineId: id,
          documentIds: docs,
          status: 'Pending Review',
          extractedFromOCR: ocr || r?.extractedFromOCR,
        };
        if (r) updateComplianceRecord(r.id, entry);
        const saved = r || addComplianceRecord(entry);
        notify('Filing saved', saved.referenceCode + ' · pending review', 'success');
        done(saved.id);
      }}
    >
      <section className="space-y-4 min-w-0">
        <Field label={scan ? 'Document image · English' : 'Attach evidence · PDF or image'}>
          <input
            type="file"
            required={scan}
            disabled={busy}
            accept={scan ? 'image/*' : 'image/*,application/pdf'}
            onChange={async (e) => {
              const f = e.target.files?.[0];
              if (!f) return;
              attach(undefined);
              edit('');
              msg('');
              recognised(false);
              if (
                f.size > 2000000 ||
                !(f.type.startsWith('image/') || (!scan && f.type === 'application/pdf'))
              ) {
                e.target.value = '';
                return notify('Unsupported file', 'Use an image or permitted PDF up to 2 MB.', 'error');
              }
              lock(true);
              try {
                const url = await fileToCompressedDataUrl(f, 1800, 0.84);
                if (url.length > 3000000) throw Error('Choose a smaller file.');
                attach({
                  name: f.name,
                  url,
                  type: f.type,
                  size: f.size,
                });
              } catch {
                notify('File read failed', undefined, 'error');
              } finally {
                lock(false);
              }
            }}
          />
        </Field>
        {file?.type.startsWith('image') ? (
          <img
            className="max-h-80 w-full object-contain bg-limestone-200"
            src={file.url}
            alt="Document preview"
          />
        ) : scan ? (
          <div className="topo-grid border border-dashed border-carbon/30 p-12 text-center caption">
            Select a clear photo of a single page
          </div>
        ) : null}
        {scan && (
          <>
            <button type="button" className={primary} disabled={!file || busy} onClick={extract}>
              Extract text
            </button>
            <p role="status" className="info">
              {progress}
            </p>
            <Field label="Document text">
              <textarea
                required
                className="!min-h-40 font-mono"
                value={text}
                onChange={(e) => edit(e.target.value)}
              />
            </Field>
          </>
        )}
      </section>
      <div className="form self-start">
        <Field wide label="Document title">
          <input required name="title" defaultValue={r?.title} />
        </Field>
        <Field label="Mine">
          <MineSelect value={id} onChange={set} />
        </Field>
        <Field label="Category">
          <select name="category" defaultValue={r?.category}>
            {categories.map((c) => (
              <option key={c}>{c}</option>
            ))}
          </select>
        </Field>
        <Field wide label="Permit, certificate or statutory reference">
          <input required name="statute" defaultValue={r?.statute} />
        </Field>
        <Field label="Responsible officer">
          <input required name="owner" defaultValue={r?.responsibleOfficer || u.name} />
        </Field>
        <Field label="Renewal or due date">
          <input required type="date" name="due" defaultValue={r?.dueDate.slice(0, 10)} />
        </Field>
        <Field wide label="Description">
          <textarea name="description" defaultValue={r?.description} />
        </Field>
        <button disabled={busy} className={accent + ' col-span-full'}>
          Save to registry
        </button>
      </div>
    </form>
  );
}
export function Scanner() {
  const nav = useNavigate();
  return (
    <>
      <Head
        title="Document scanner"
        section="Registry / Intake"
        sub="English OCR runs in your browser. Verify names, numbers and dates before saving."
      />
      <div className="panel">
        <Filing scan done={(id) => nav('/compliance?focus=' + id)} />
      </div>
    </>
  );
}
export function Registry() {
  const { s, u, site, match, test, bar, focus, select, verifyComplianceRecord, review } = useDesk(),
    { notify } = useUi();
  const [cat, category] = useState(''),
    [status, filter] = useState(''),
    [editing, toggle] = useState(false),
    [reason, explain] = useState('');
  const rows = s.complianceRecords
    .filter(match)
    .filter(
      (r) =>
        test(r.title, r.statute, r.referenceCode, r.responsibleOfficer) &&
        (!cat || r.category === cat) &&
        (!status || r.status === status),
    );
  const r = s.complianceRecords.find((x) => x.id === focus);
  function close() {
    toggle(false);
    explain('');
    select();
  }
  function verify(ok: boolean) {
    if (!r) return;
    if (!ok && !reason.trim()) return notify('Enter a rejection reason', undefined, 'warning');
    verifyComplianceRecord(r.id, ok ? 'Compliant' : 'Non-Compliant', reason || 'Evidence verified');
    notify('Decision recorded', r.title, 'success');
    close();
  }
  return (
    <>
      <Head
        title="Compliance registry"
        section="Statutory governance"
        sub="Fictional records and sample documents. Edits return a filing to review."
      >
        {u.role !== 'regulator' && (
          <>
            <button className={accent} onClick={() => select('new')}>
              Add record
            </button>
            <Link className={secondary} to="/ocr">
              Scan document
            </Link>
          </>
        )}
      </Head>
      <div className="bar">
        {bar}
        <Pick label="All categories" items={categories} value={cat} onChange={category} />
        <Pick label="All statuses" items={statuses} value={status} onChange={filter} />
        <button
          className={primary}
          onClick={() =>
            downloadCsvFile(
              'registry.csv',
              ['Reference', 'Mine', 'Category', 'Document', 'Statute', 'Owner', 'Due', 'Status'],
              rows.map((r) => [
                r.referenceCode,
                site(r.mineId),
                r.category,
                r.title,
                r.statute,
                r.responsibleOfficer,
                r.dueDate,
                r.status,
              ]),
            )
          }
        >
          Export CSV
        </button>
      </div>
      <Table
        rows={rows}
        cols={[
          [
            'Document',
            (r) => (
              <button className="link" onClick={() => select(r.id)}>
                <span className="caption block">
                  {r.referenceCode} · {r.category}
                </span>
                {r.title}
              </button>
            ),
            (r) => r.title,
          ],
          ['Mine', (r) => site(r.mineId), (r) => r.mineId],
          ['Officer', (r) => r.responsibleOfficer],
          ['Due date', (r) => short(r.dueDate), (r) => r.dueDate],
          ['Status', (r) => <Tag status={r.status} />, (r) => r.status],
          [
            'Evidence',
            (r) => (
              <button className="link" onClick={() => select(r.id)}>
                {r.documentIds.length} files ↗
              </button>
            ),
          ],
        ]}
      />
      {(r || (u.role !== 'regulator' && focus === 'new')) && (
        <Modal
          title={r?.title || 'Add compliance record'}
          eyebrow={r?.referenceCode || 'Intake'}
          open
          onClose={close}
        >
          {editing || !r ? (
            <Filing r={r} done={close} />
          ) : (
            <div className="info space-y-4">
              <Tag status={r.status} />
              <p>
                <b>{r.statute}</b> · {site(r.mineId)} · {r.responsibleOfficer} · Due {short(r.dueDate)}
              </p>
              <p>{r.description}</p>
              <p>{r.remarks}</p>
              {u.role !== 'regulator' && (
                <button className={secondary} onClick={() => toggle(true)}>
                  Edit / upload
                </button>
              )}
              {s.documents
                .filter((d) => r.documentIds.includes(d.id))
                .map((d) => (
                  <div key={d.id} className="panel">
                    <b>{d.fileName}</b> · {d.uploadedBy} · {d.verificationStatus}
                    {d.dataUrl ? (
                      <>
                        <a className="link block" download={d.fileName} href={d.dataUrl}>
                          Download evidence
                        </a>
                        {d.mimeType.startsWith('image') && (
                          <img className="w-full max-h-64 object-contain" src={d.dataUrl} alt={d.title} />
                        )}
                      </>
                    ) : (
                      <p>Fictional document entry · metadata only</p>
                    )}
                    <p className="whitespace-pre-wrap">{d.extractedText}</p>
                  </div>
                ))}
              {review && (
                <div className="buttons">
                  <input
                    placeholder="Review remarks"
                    className="control flex-1"
                    value={reason}
                    onChange={(e) => explain(e.target.value)}
                  />
                  <button className={primary} onClick={() => verify(true)}>
                    Approve
                  </button>
                  <button className={accent} onClick={() => verify(false)}>
                    Reject
                  </button>
                </div>
              )}
              <h3 className="subhead">Filing history</h3>
              {s.auditLogs
                .filter((a) => a.entityId === r.id)
                .map((a) => (
                  <p key={a.id} className="hairline-b">
                    {stamp(a.timestamp)} · {a.actorName} · {a.newStatus} · {a.details}
                  </p>
                ))}
              <p className="caption">
                {r.lastVerifiedDate ? 'Last review · ' + short(r.lastVerifiedDate) : 'No verification date'}
              </p>
            </div>
          )}
        </Modal>
      )}
    </>
  );
}
const shifts = ['Morning', 'Afternoon', 'Night'];
const marks = ['Present', 'Absent', 'On Leave', 'Restricted'] as const;
export function Workforce() {
  const {
    s,
    match,
    mine,
    site,
    bar,
    test,
    focus,
    select,
    addWorker,
    updateWorker,
    addContractor,
    updateContractor,
    markAttendance,
    u,
  } = useDesk();
  const manage = ['corporate_admin', 'mine_manager'].includes(u.role);
  const { notify } = useUi();
  const [tab, view] = useState('Attendance'),
    [day, choose] = useState(dateVal(s.currentTimeIso)),
    [shift, filter] = useState('');
  const company = tab === 'Contractors';
  const contractor = (id: string) => s.contractors.find((c) => c.id === id);
  const rows = s.workers
    .filter(match)
    .filter(
      (w) =>
        test(w.name, w.employeeCode, w.role, contractor(w.contractorId)?.name) &&
        (!shift || shift === w.shift),
    );
  const companies = s.contractors.filter(
    (c) => (!mine || c.mineIds.includes(mine)) && test(c.name, c.trade, c.registrationNo, c.contactPerson),
  );
  const w = s.workers.find((w) => w.id === focus),
    c = contractor(focus);
  const log = (w: Worker) => s.attendance.find((a) => a.workerId === w.id && a.date === day);
  const expires = (w: Worker) => new Date(Date.parse(w.trainingDate) + 365 * 86400000).toISOString();
  const [id, set] = useState(mine || s.mines[0].id);
  function save(form: HTMLFormElement) {
    const v = (k: string) => field(form, k),
      data = new FormData(form);
    if (!v('name') || !v('code')) return notify('Name and code required', undefined, 'warning');
    if (company) {
      const mineIds = data.getAll('sites').map(String);
      if (!mineIds.length) return notify('Choose a mine', undefined, 'warning');
      if (s.contractors.some((a) => a.registrationNo === v('code') && a.id !== c?.id))
        return notify('Registration already exists', undefined, 'warning');
      const rec: Omit<Contractor, 'id'> = {
        name: v('name'),
        registrationNo: v('code'),
        trade: v('trade'),
        mineIds,
        contactPerson: v('person'),
        phone: v('phone'),
        email: v('email'),
        licenseExpiry: v('expiry'),
        safetyScore: +v('score'),
        status: v('status') as Contractor['status'],
      };
      if (c) updateContractor(c.id, rec);
      else addContractor(rec);
    } else {
      if (s.workers.some((a) => a.employeeCode === v('code') && a.id !== w?.id))
        return notify('Employee code already exists', undefined, 'warning');
      const rec: Omit<Worker, 'id'> = {
        name: v('name'),
        employeeCode: v('code'),
        role: v('role'),
        mineId: id,
        contractorId: v('contractor'),
        trainingDate: v('training'),
        medicalValidUntil: v('medical'),
        inductionStatus: v('status') as Worker['inductionStatus'],
        shift: v('shift') as Worker['shift'],
        ppeVerified: data.has('ppe'),
      };
      if (w) updateWorker(w.id, rec);
      else addWorker(rec);
    }
    select();
    notify('Directory saved', v('name'), 'success');
  }
  const input = (label: string, key: string, value?: string | number, type = 'text') => (
    <Field label={label}>
      <input
        type={type}
        name={key}
        defaultValue={value}
        required
        min={type === 'number' ? 0 : undefined}
        max={type === 'number' ? 100 : undefined}
      />
    </Field>
  );
  return (
    <>
      <Head
        title="Workforce & contractors"
        section="Labour / Shift register"
        sub="Sample roster · Training validity uses an illustrative 365-day cycle."
      >
        {manage && (
          <button
            className={accent}
            onClick={() => {
              set(mine || s.mines[0].id);
              select('new');
            }}
          >
            {company ? 'Add contractor' : 'Add worker'}
          </button>
        )}
      </Head>
      <div className="bar">
        {['Attendance', 'Workers', 'Contractors'].map((t) => (
          <button
            key={t}
            className={tab === t ? primary : secondary}
            onClick={() => {
              view(t);
              select();
            }}
          >
            {t}
          </button>
        ))}
      </div>
      <div className="bar">
        {bar}
        {!company && <Pick items={shifts} label="All shifts" value={shift} onChange={filter} />}
        {tab === 'Attendance' && (
          <>
            <input
              aria-label="Attendance date"
              type="date"
              value={day}
              onChange={(e) => choose(e.target.value || dateVal(s.currentTimeIso))}
            />
            <button
              className={secondary}
              onClick={() =>
                downloadCsvFile(
                  'attendance-' + day + '.csv',
                  ['Date', 'Worker', 'Contractor', 'Site', 'Shift', 'Status', 'Check-in', 'PPE'],
                  rows.map((w) => [
                    day,
                    w.name,
                    contractor(w.contractorId)?.name,
                    site(w.mineId),
                    log(w)?.shift || w.shift,
                    log(w)?.status || 'Unmarked',
                    log(w)?.checkInTime,
                    log(w)?.ppeCheckPassed ?? w.ppeVerified,
                  ]),
                )
              }
            >
              Export attendance
            </button>
          </>
        )}
      </div>
      {company ? (
        <Table
          rows={companies}
          cols={[
            [
              'Contractor',
              (c) => (
                <button disabled={!manage} className={manage ? 'link' : ''} onClick={() => select(c.id)}>
                  {c.name}
                  <span className="caption block">{c.registrationNo}</span>
                </button>
              ),
              (c) => c.name,
            ],
            ['Trade', (c) => c.trade],
            [
              'Contact',
              (c) => (
                <>
                  {c.contactPerson}
                  <br />
                  {c.phone}
                </>
              ),
            ],
            ['Licence expiry', (c) => short(c.licenseExpiry), (c) => c.licenseExpiry],
            ['Safety', (c) => c.safetyScore + '/100'],
            ['Status', (c) => <Tag status={c.status} />],
          ]}
        />
      ) : (
        <>
          <p className="caption mb-3">
            {rows.length} workers · {rows.filter((w) => log(w)?.status === 'Present').length} present on {day}
          </p>
          <Table
            rows={rows}
            cols={[
              [
                'Worker / Edit',
                (w) => (
                  <button
                    disabled={!manage}
                    className={manage ? 'link' : ''}
                    onClick={() => {
                      set(w.mineId);
                      select(w.id);
                    }}
                  >
                    {w.name}
                    <span className="caption block">
                      {w.employeeCode} / {w.role}
                    </span>
                  </button>
                ),
                (w) => w.name,
              ],
              ['Contractor', (w) => contractor(w.contractorId)?.name],
              [
                'Shift',
                (w) => (
                  <>
                    {site(w.mineId)}
                    <p className="caption">{w.shift}</p>
                  </>
                ),
                (w) => w.shift,
              ],
              ['Induction', (w) => <Tag status={w.inductionStatus} />],
              [
                'Training until',
                (w) => (
                  <span className={expires(w) < s.currentTimeIso ? 'text-critical' : ''}>
                    {short(expires(w))}
                  </span>
                ),
                (w) => expires(w),
              ],
              ['PPE', (w) => (w.ppeVerified ? 'Verified' : 'Pending')],
              [
                tab === 'Attendance' ? 'Attendance' : 'Medical until',
                (w) =>
                  tab === 'Attendance' ? (
                    <select
                      className="control"
                      disabled={u.role === 'regulator'}
                      aria-label={'Attendance for ' + w.name}
                      value={log(w)?.status || ''}
                      onChange={(e) => {
                        const status = e.target.value as AttendanceRecord['status'];
                        markAttendance({
                          workerId: w.id,
                          mineId: w.mineId,
                          shift: w.shift,
                          date: day,
                          status,
                          ppeCheckPassed: w.ppeVerified,
                          checkInTime:
                            status === 'Present'
                              ? new Date(s.currentTimeIso).toTimeString().slice(0, 5)
                              : undefined,
                        });
                        notify('Attendance recorded', w.name + ' · ' + status, 'success');
                      }}
                    >
                      <option value="" disabled>
                        Mark attendance
                      </option>
                      {marks.map((t) => (
                        <option key={t}>{t}</option>
                      ))}
                    </select>
                  ) : (
                    short(w.medicalValidUntil)
                  ),
              ],
            ]}
          />
        </>
      )}
      {manage && (w || c || focus === 'new') && (
        <Modal
          title={(w || c ? 'Edit ' : 'Add ') + (company ? 'contractor' : 'worker')}
          open
          onClose={() => select()}
        >
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              save(e.currentTarget);
            }}
          >
            {input('Name', 'name', c?.name || w?.name)}
            {input(company ? 'Registration' : 'Employee code', 'code', c?.registrationNo || w?.employeeCode)}
            {company ? (
              <>
                {input('Trade', 'trade', c?.trade)}
                {input('Contact person', 'person', c?.contactPerson)}
                {input('Phone', 'phone', c?.phone, 'tel')}
                {input('Email', 'email', c?.email, 'email')}
                {input('Licence expiry', 'expiry', c?.licenseExpiry.slice(0, 10), 'date')}
                {input('Safety score / 100', 'score', c?.safetyScore ?? 0, 'number')}
                <Field label="Compliance status">
                  <select name="status" defaultValue={c?.status}>
                    <option>Active</option>
                    <option>Probation</option>
                    <option>Suspended</option>
                  </select>
                </Field>
                <Field wide label="Assigned sites">
                  <div className="buttons">
                    {s.mines.map((m) => (
                      <label key={m.id} className="info">
                        <input
                          type="checkbox"
                          name="sites"
                          value={m.id}
                          defaultChecked={c ? c.mineIds.includes(m.id) : m.id === id}
                        />{' '}
                        {m.code}
                      </label>
                    ))}
                  </div>
                </Field>
              </>
            ) : (
              <>
                <Field label="Mine">
                  <MineSelect value={id} onChange={set} />
                </Field>
                <Field label="Contractor">
                  <select name="contractor" required defaultValue={w?.contractorId}>
                    {s.contractors
                      .filter((c) => c.mineIds.includes(id))
                      .map((c) => (
                        <option value={c.id} key={c.id}>
                          {c.name}
                        </option>
                      ))}
                  </select>
                </Field>
                {input('Job title', 'role', w?.role)}
                <Field label="Shift">
                  <select name="shift" defaultValue={w?.shift}>
                    {shifts.map((t) => (
                      <option key={t}>{t}</option>
                    ))}
                  </select>
                </Field>
                {input('Training date', 'training', w?.trainingDate.slice(0, 10), 'date')}
                {input('Medical valid until', 'medical', w?.medicalValidUntil.slice(0, 10), 'date')}
                <Field label="Safety induction">
                  <select name="status" defaultValue={w?.inductionStatus}>
                    <option>Pending</option>
                    <option>Valid</option>
                    <option>Expiring Soon</option>
                    <option>Expired</option>
                  </select>
                </Field>
                <Field label="PPE verified">
                  <input type="checkbox" name="ppe" defaultChecked={w?.ppeVerified} />
                </Field>
              </>
            )}
            <button className={accent + ' col-span-full'}>Save details</button>
          </form>
        </Modal>
      )}
    </>
  );
}
