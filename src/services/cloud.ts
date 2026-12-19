import {
  collection,
  doc,
  onSnapshot,
  serverTimestamp,
  writeBatch,
  type DocumentData,
  type QuerySnapshot,
  type WriteBatch,
} from 'firebase/firestore';
import { signOut } from 'firebase/auth';
import { get, set } from 'idb-keyval';
import { auth, db } from '../firebase';
import { createSeedState } from '../data/seedData';
import type {
  AppState,
  UserRole,
  AuditLogEntry,
  AppNotification,
  OfflineQueuedReport,
  Incident,
} from '../types/models';
import { runRuleBasedRiskEngine } from './riskEngine';
import { rate, score } from './metrics';
import { uid } from '../utils/format';

export const localMode = sessionStorage.getItem('mg:sandbox') === '1';
export function mode(local: boolean) {
  sessionStorage.setItem('mg:sandbox', local ? '1' : '0');
  location.replace('/login');
}
export const roles = {
  admin: 'corporate_admin',
  manager: 'mine_manager',
  safety: 'safety_officer',
  regulator: 'regulator',
} as const;
export const emails: Record<UserRole, string> = {
  corporate_admin: 'admin@mineguard.demo',
  mine_manager: 'manager@mineguard.demo',
  safety_officer: 'safety@mineguard.demo',
  regulator: 'regulator@mineguard.demo',
};
export type Profile = { uid: string; role: keyof typeof roles; email: string; name: string; mineId?: string };
export type LinkStatus = 'Connecting' | 'Live' | 'Saving' | 'Cached' | 'Offline' | 'Save failed';
const kinds = [
  'incidents',
  'correctiveActions',
  'inspections',
  'complianceRecords',
  'environmentalReadings',
  'documents',
  'contractors',
  'workers',
  'attendance',
] as const;
type Kind = (typeof kinds)[number];
const entities: Record<Kind, AuditLogEntry['entityType']> = {
  incidents: 'incident',
  correctiveActions: 'action',
  inspections: 'inspection',
  complianceRecords: 'compliance',
  environmentalReadings: 'environment',
  documents: 'document',
  contractors: 'contractor',
  workers: 'worker',
  attendance: 'worker',
};
const rows = collection(db, 'mgRows');
const ref = (key: string) => doc(rows, key);
const clean = <T>(v: T): T => JSON.parse(JSON.stringify(v));
const status = (r: DocumentData) => r.status ?? r.verificationStatus ?? r.inductionStatus ?? 'Recorded';
const stamp = (x: DocumentData) => x.at?.toDate()?.toISOString() ?? new Date().toISOString();
const rowKey = (kind: Kind, r: DocumentData) =>
  kind + '_' + (kind === 'attendance' ? r.workerId + '_' + r.date : r.id);
const parts = 560000;
const base = (p: Profile) => ({ by: p.uid, role: p.role, name: p.name, at: serverTimestamp() });
export const privateKey = (p: Profile) => 'mg:private:' + db.app.options.projectId + ':' + p.uid;
type PrivateData = {
  offlineQueue: OfflineQueuedReport[];
  drafts: Incident[];
  demoOffline: boolean;
  read: string[];
  ack: string[];
};
export function stash(p: Profile, s: AppState) {
  const local: PrivateData = {
    offlineQueue: s.offlineQueue,
    drafts: s.incidents.filter((i) => i.isDraft),
    demoOffline: s.demoOffline,
    read: s.notifications.filter((n) => n.read).map((n) => n.id),
    ack: s.riskAlerts.filter((a) => a.acknowledged).map((a) => a.id),
  };
  return set(privateKey(p), local);
}
export async function initialFor(p: Profile) {
  const s = createSeedState();
  const local = await get<PrivateData>(privateKey(p));
  const person = s.users.find((u) => u.role === roles[p.role])!;
  s.currentUserId = person.id;
  for (const u of s.users.slice(0, 4)) u.email = emails[u.role];
  person.name = p.name;
  person.email = p.email;
  person.avatarInitials = p.name
    .trim()
    .split(/\s+/)
    .slice(0, 2)
    .map((w) => w[0])
    .join('')
    .toUpperCase();
  if (person.assignedMineId) person.assignedMineId = p.mineId || 'mine-jhr';
  s.incidents = local?.drafts ?? [];
  s.offlineQueue = local?.offlineQueue ?? [];
  s.demoOffline = !!local?.demoOffline;
  s.auditLogs = [];
  s.notifications = [];
  s.riskAlerts = [];
  return { s, local };
}

// Explicit, one-time initialization. Every site sees the same seeded record timestamps.
export async function initializeNetwork(p: Profile) {
  const batch = writeBatch(db),
    s = createSeedState();
  batch.set(ref('network'), { ...base(p), kind: 'network', offset: 0, rev: 1, history: s.history });
  for (const kind of kinds) {
    for (const r of s[kind]) {
      const data: DocumentData = clean(r);
      if (kind === 'correctiveActions') data.dueMs = Date.parse(data.dueDate);
      batch.set(ref(rowKey(kind, r)), {
        ...base(p),
        kind,
        rev: 1,
        seed: true,
        order: s[kind].indexOf(r as never),
        data,
      });
    }
  }
  await batch.commit();
}

// Immutable, bounded evidence chunks. Only new files are sent with a changed record.
function encode(item: DocumentData, batch: WriteBatch, p: Profile, existing: Set<string>) {
  const r: DocumentData = clean(item);
  delete r._rev;
  if (r.dueDate && r.incidentId) r.dueMs = Date.parse(r.dueDate);
  for (const f of [r, ...(r.attachments || []), ...(r.evidence || [])]) {
    if (!f.dataUrl?.startsWith('data:')) continue;
    const data = f.dataUrl as string;
    if (data.length > 3000000) throw Error('Choose a smaller attachment (up to 2 MB).');
    f.chunks = Math.ceil(data.length / parts);
    delete f.dataUrl;
    for (let n = 0; n < f.chunks; n++) {
      const key = 'file_' + f.id + '_' + n;
      if (!existing.has(key))
        batch.set(ref(key), { kind: 'file', ...base(p), content: data.slice(n * parts, (n + 1) * parts) });
    }
  }
  return r;
}
function decode(row: DocumentData, files: Map<string, string>) {
  const r = row.data;
  r._rev = row.rev;
  for (const f of [
    r,
    ...(Array.isArray(r.attachments) ? r.attachments : []),
    ...(Array.isArray(r.evidence) ? r.evidence : []),
  ]) {
    if (!f || typeof f !== 'object') continue;
    if (Number.isInteger(f.chunks) && f.chunks > 0 && f.chunks <= 6)
      f.dataUrl = Array.from({ length: f.chunks }, (_, n) => files.get('file_' + f.id + '_' + n) || '').join(
        '',
      );
    if (
      f.dataUrl &&
      (typeof f.dataUrl !== 'string' ||
        !/^(data:(image\/(jpeg|png|webp)|application\/pdf);base64,|\/images\/[a-z0-9-]+\.jpg$)/i.test(
          f.dataUrl,
        ))
    )
      delete f.dataUrl;
  }
  return r;
}
function audit(row: DocumentData): AuditLogEntry {
  const rec = row.info;
  return {
    id: row.id,
    entityType: entities[rec.kind as Kind] || 'system',
    entityId: rec.id,
    entityRef: rec.ref,
    action: rec.action,
    actorId: row.by,
    actorRole: roles[row.role as Profile['role']],
    actorName: row.name,
    timestamp: stamp(row),
    previousStatus: rec.before,
    newStatus: rec.after,
    details: rec.details,
    mineId: rec.mineId,
  };
}
function notice(a: AuditLogEntry, read: Set<string>): AppNotification {
  const severe = a.action.includes('ESCALATED') || a.newStatus === 'Breach';
  return {
    id: a.id,
    read: read.has(a.id),
    title: a.action.replace(/_/g, ' ') + ' · ' + (a.entityRef || a.entityId),
    message: a.actorName + ' · ' + a.details,
    severity: severe ? 'critical' : a.newStatus === 'Closed' ? 'low' : 'info',
    targetRoles: Object.values(roles),
    createdAt: a.timestamp,
    entityType:
      a.entityType === 'incident' ||
      a.entityType === 'action' ||
      a.entityType === 'compliance' ||
      a.entityType === 'environment'
        ? a.entityType
        : undefined,
    entityId: a.entityId,
    mineId: a.mineId,
  };
}
export class CloudSession {
  private files = new Set<string>();
  private snapshot?: QuerySnapshot;
  private pending = 0;
  private error = '';
  private suggestedRead = new Set<string>();
  private suggestedAck = new Set<string>();
  private apply?: (fn: (s: AppState) => AppState) => void;
  private signal?: (status: LinkStatus, error: string) => void;
  constructor(
    readonly profile: Profile,
    local?: PrivateData,
  ) {
    this.suggestedRead = new Set(local?.read);
    this.suggestedAck = new Set(local?.ack);
  }
  get isAdmin() {
    return this.profile.role === 'admin';
  }
  logout() {
    return signOut(auth);
  }
  listen(
    apply: NonNullable<CloudSession['apply']>,
    signal: NonNullable<CloudSession['signal']>,
    fatal: (reason: string) => void,
  ) {
    this.apply = apply;
    this.signal = signal;
    const stop = onSnapshot(
      rows,
      { includeMetadataChanges: true },
      (snap) => {
        if (snap.metadata.hasPendingWrites && this.snapshot) {
          signal('Saving', this.error);
          return;
        }
        if (!snap.docs.some((d) => d.id === 'network')) {
          if (!snap.metadata.fromCache) fatal('initialize');
          else if (!navigator.onLine && !this.snapshot) fatal('offline · open the app online first');
          return;
        }
        this.snapshot = snap;
        if (!this.pending) this.refresh();
      },
      (err) => fatal(err.code),
    );
    return () => {
      stop();
      this.apply = undefined;
      this.signal = undefined;
    };
  }
  private refresh() {
    const snap = this.snapshot;
    if (!snap || !this.apply) return;
    const docs = snap.docs.map((d) => ({ ...d.data(), id: d.id }) as DocumentData);
    const net = docs.find((d) => d.id === 'network')!;
    const files = new Map<string, string>(
      docs.filter((d) => d.kind === 'file').map((d) => [d.id, d.content]),
    );
    this.files = new Set(files.keys());
    const ordered = docs.sort(
      (a, b) =>
        Number(!!a.seed) - Number(!!b.seed) ||
        (b.at?.toMillis() ?? 0) - (a.at?.toMillis() ?? 0) ||
        (a.order ?? 0) - (b.order ?? 0),
    );
    this.apply((prev) => {
      const next = {
        ...prev,
        offsetHours: net.offset,
        currentTimeIso: new Date(Date.now() + net.offset * 3600000).toISOString(),
      };
      for (const k of kinds) {
        const values = ordered.filter((x) => x.kind === k).map((x) => decode(x, files));
        Object.assign(next, { [k]: values });
      }
      next.incidents = [...prev.incidents.filter((i) => i.isDraft), ...next.incidents];
      next.auditLogs = ordered.filter((x) => x.kind === 'event').map(audit);
      const read = new Set([
        ...this.suggestedRead,
        ...prev.notifications.filter((n) => n.read).map((n) => n.id),
      ]);
      next.notifications = next.auditLogs
        .filter((a) => ['action', 'incident', 'compliance', 'environment'].includes(a.entityType))
        .map((a) => notice(a, read));
      next.riskAlerts = runRuleBasedRiskEngine(next).map((x) =>
        this.suggestedAck.has(x.id) ? { ...x, acknowledged: true, acknowledgedBy: this.profile.name } : x,
      );
      this.suggestedRead.clear();
      this.suggestedAck.clear();
      const history = prev.history.length > 5 ? prev.history : net.history;
      const point = { at: next.currentTimeIso, risk: score(next), compliance: rate(next) };
      const last = history[history.length - 1];
      next.history =
        last?.risk === point.risk && last?.compliance === point.compliance
          ? history
          : [...history.slice(-119), point];
      return next;
    });
    this.signal?.(
      this.error
        ? 'Save failed'
        : snap.metadata.hasPendingWrites
          ? 'Saving'
          : snap.metadata.fromCache
            ? 'Cached'
            : 'Live',
      this.error,
    );
  }
  // Send only changed rows. The rules reject conflicting revisions and require a
  // matching immutable audit event in the same atomic batch.
  async push(old: AppState, next: AppState) {
    const p = this.profile;
    const prior = this.snapshot;
    const batch = writeBatch(db);
    let writes = 0;
    const files = new Set(this.files);
    const logs = next.auditLogs.filter((l) => !old.auditLogs.includes(l));
    try {
      for (const kind of kinds) {
        if (old[kind] === next[kind]) continue;
        for (const item of next[kind]) {
          const r = item as DocumentData;
          if (r.isDraft) continue;
          const before = old[kind].find((v) => v.id === r.id) as DocumentData | undefined;
          if (r === before) continue;
          const key = rowKey(kind, r),
            event = 'event_' + uid('EV');
          if (before)
            for (const f of [before, ...(before.evidence || []), ...(before.attachments || [])]) {
              if (f.dataUrl)
                for (let n = 0; n < Math.ceil(f.dataUrl.length / parts); n++)
                  files.add('file_' + f.id + '_' + n);
            }
          const data = encode(r, batch, p, files);
          if (before && JSON.stringify(data) === JSON.stringify(encode(before, batch, p, files))) continue;
          const rev = (before?._rev ?? 0) + 1;
          r._rev = rev;
          const log = logs.find((a) => a.entityId === (kind === 'attendance' ? r.workerId : r.id));
          const info = clean({
            kind,
            id: r.id,
            ref: r.referenceCode || r.employeeCode || r.registrationNo || r.workerId || r.id,
            mineId: r.mineId,
            before: before ? status(before) : '',
            after: status(r),
            action:
              log?.action ||
              (kind === 'attendance'
                ? 'ATTENDANCE_RECORDED'
                : kind === 'incidents'
                  ? 'INCIDENT_REPORTED'
                  : kind.toUpperCase() + '_UPDATED'),
            details: log?.details || r.title || r.name || r.status || 'Updated record',
          });
          batch.set(ref(key), { ...base(p), kind, rev, data, event });
          batch.set(ref(event), { ...base(p), kind: 'event', key, rev, info });
          writes++;
        }
      }
      if (next.offsetHours !== old.offsetHours) {
        batch.update(ref('network'), { offset: next.offsetHours, ...base(p) });
        writes++;
      }
      if (!writes) return;
      this.pending++;
      this.error = '';
      this.signal?.('Saving', '');
      try {
        await batch.commit();
      } finally {
        this.pending--;
      }
    } catch (e) {
      console.error('Cloud write rejected', e);
      this.error =
        'Change was not saved. Check role, connection and conflicting edits. ' +
        (e instanceof Error ? e.message : '');
      this.signal?.('Save failed', this.error);
      if (!this.pending) this.refresh();
      throw e;
    }
    if (!this.pending && this.snapshot !== prior) this.refresh();
  }
}
