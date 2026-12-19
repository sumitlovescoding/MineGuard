import { CloudSession, stash, type LinkStatus } from '../services/cloud';
import React, { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react';
import { createSeedState } from '../data/seedData';
import { demoAuth } from '../services/auth';
import { score, rate } from '../services/metrics';
import { isEnvBreach, runRuleBasedRiskEngine } from '../services/riskEngine';
import { localPersistenceService } from '../services/storageService';
import type {
  ActionStatus,
  AppNotification,
  AppState,
  AttendanceRecord,
  AuditLogEntry,
  ComplianceDocument,
  ComplianceRecord,
  Contractor,
  CorrectiveAction,
  EnvironmentalReading,
  Incident,
  Inspection,
  MediaAttachment,
  OfflineQueuedReport,
  Severity,
  User,
  UserRole,
  ViolationCategory,
  Worker,
} from '../types/models';
import { uid } from '../utils/format';

export interface DerivedMetrics {
  complianceRate: number;
  activeIncidents: number;
  criticalIncidents: number;
  criticalRiskZones: number;
  overdueActions: number;
  pendingApprovals: number;
  unackAlerts: number;
  totalWorkers: number;
  presentToday: number;
  envBreaches: number;
  offlinePendingCount: number;
}

interface AppContextValue {
  cloud?: CloudSession;
  linkStatus: LinkStatus;
  syncError: string;
  state: AppState;
  currentUser: User | null;
  isOnlineEffective: boolean;
  browserOnline: boolean;
  metrics: DerivedMetrics;
  // Auth & Role
  loginAsRole: (role: UserRole) => User;
  loginWithEmail: (email: string) => User | null;
  logout: () => void;
  switchRole: (role: UserRole) => User;
  // Offline & Sync
  setDemoOffline: (offline: boolean) => void;
  enqueueOfflineReport: (
    payload: Omit<Incident, 'id' | 'referenceCode' | 'updatedAt'>,
  ) => Promise<OfflineQueuedReport>;
  updateQueuedReport: (id: string, patch: Partial<OfflineQueuedReport['payload']>) => Promise<void>;
  deleteQueuedReport: (id: string) => Promise<void>;
  syncOfflineQueue: () => Promise<{ synced: number; skipped: number }>;
  // Incidents
  createIncident: (
    payload: Omit<Incident, 'id' | 'referenceCode' | 'updatedAt'>,
    options?: { forceOnline?: boolean },
  ) => Promise<{ incident?: Incident; queued?: OfflineQueuedReport }>;
  updateIncident: (id: string, patch: Partial<Incident>) => void;
  deleteDraftIncident: (id: string) => void;
  // Corrective Actions (Steps 5, 6, 8)
  assignCorrectiveAction: (input: {
    incidentId?: string;
    mineId: string;
    zoneId: string;
    title: string;
    description: string;
    instructions: string;
    department: string;
    assignedToUserId: string;
    priority: Severity;
    dueDate: string;
  }) => CorrectiveAction;
  updateActionStatus: (
    actionId: string,
    status: ActionStatus,
    extra?: { progressPercent?: number; resolutionNotes?: string },
  ) => void;
  addActionEvidence: (actionId: string, attachment: MediaAttachment) => void;
  submitActionForApproval: (actionId: string, resolutionNotes: string, evidence?: MediaAttachment[]) => void;
  reviewAction: (
    actionId: string,
    decision: 'approved' | 'rejected' | 'changes_requested',
    remarks: string,
  ) => void;
  // Escalation & Time Control
  advanceTimeHours: (hours: number) => { newlyOverdue: number };
  // Risk Engine & Simulations
  runRiskAnalysis: () => { totalAlerts: number; newAlerts: number };
  acknowledgeRiskAlert: (alertId: string) => void;
  simulateRecurringViolation: () => { count: number; zoneName: string };
  simulateEnvironmentalAnomaly: (mineId?: string) => EnvironmentalReading;
  // Environmental
  addEnvironmentalReading: (reading: Omit<EnvironmentalReading, 'id' | 'status'>) => EnvironmentalReading;
  // Compliance Registry
  addComplianceRecord: (record: Omit<ComplianceRecord, 'id' | 'referenceCode'>) => ComplianceRecord;
  updateComplianceRecord: (id: string, patch: Partial<ComplianceRecord>) => void;
  verifyComplianceRecord: (id: string, decision: 'Compliant' | 'Non-Compliant', remarks?: string) => void;
  addDocument: (doc: Omit<ComplianceDocument, 'id' | 'uploadedAt'>) => ComplianceDocument;
  // Inspections
  createInspection: (inspection: Omit<Inspection, 'id' | 'referenceCode'>) => Inspection;
  // Contractors & Workforce
  addContractor: (c: Omit<Contractor, 'id'>) => Contractor;
  updateContractor: (id: string, patch: Partial<Contractor>) => void;
  addWorker: (w: Omit<Worker, 'id'>) => Worker;
  updateWorker: (id: string, patch: Partial<Worker>) => void;
  markAttendance: (rec: Omit<AttendanceRecord, 'id'>) => void;
  // Notifications
  markNotificationRead: (id: string) => void;
  markAllNotificationsRead: () => void;
  // Reset
  resetDemoData: () => Promise<void>;
}

const AppContext = createContext<AppContextValue | null>(null);

function makeAudit(
  state: AppState,
  actor: User | null,
  entry: Omit<AuditLogEntry, 'id' | 'timestamp' | 'actorId' | 'actorName' | 'actorRole'> & {
    overrideActor?: { id: string; name: string; role: UserRole };
  },
): AuditLogEntry {
  return {
    id: uid('AUD'),
    timestamp: state.currentTimeIso,
    actorId: entry.overrideActor?.id || actor?.id || 'system',
    actorName: entry.overrideActor?.name || actor?.name || 'System',
    actorRole: entry.overrideActor?.role || actor?.role || 'corporate_admin',
    action: entry.action,
    entityType: entry.entityType,
    entityId: entry.entityId,
    entityRef: entry.entityRef,
    previousStatus: entry.previousStatus,
    newStatus: entry.newStatus,
    details: entry.details,
    mineId: entry.mineId,
  };
}

function makeNotification(
  nowIso: string,
  n: Omit<AppNotification, 'id' | 'createdAt' | 'read'>,
): AppNotification {
  return {
    id: uid('NTF'),
    createdAt: nowIso,
    read: false,
    ...n,
  };
}

export function AppProvider({
  children,
  initial,
  cloud,
  onFatal,
}: {
  children: React.ReactNode;
  initial: AppState;
  cloud?: CloudSession;
  onFatal: (reason: string) => void;
}) {
  const [linkStatus, signal] = useState<LinkStatus>('Connecting');
  const [syncError, report] = useState('');
  const [ready, show] = useState(!cloud);
  const [state, setState] = useState(initial);
  const [browserOnline, setBrowserOnline] = useState<boolean>(
    typeof navigator !== 'undefined' ? navigator.onLine : true,
  );
  const stateRef = useRef(state);
  useEffect(() => {
    if (!cloud) return;
    return cloud.listen(
      (fn) => {
        const next = fn(stateRef.current);
        stateRef.current = next;
        setState(next);
        show(true);
      },
      (status, message) => {
        signal(status);
        report(message);
      },
      onFatal,
    );
  }, [cloud, onFatal]);
  // Track real browser online/offline state
  useEffect(() => {
    const onOnline = () => setBrowserOnline(true);
    const onOffline = () => setBrowserOnline(false);
    window.addEventListener('online', onOnline);
    window.addEventListener('offline', onOffline);
    return () => {
      window.removeEventListener('online', onOnline);
      window.removeEventListener('offline', onOffline);
    };
  }, []);

  const currentUser = useMemo(
    () => state.users.find((u) => u.id === state.currentUserId) || null,
    [state.users, state.currentUserId],
  );

  const isOnlineEffective = browserOnline && !state.demoOffline;

  const commit = useCallback(
    (updater: (prev: AppState) => AppState) => {
      const old = stateRef.current;
      const prev = { ...old, currentTimeIso: new Date(Date.now() + old.offsetHours * 3600000).toISOString() };
      const next = updater(prev);
      if (
        next.incidents !== old.incidents ||
        next.correctiveActions !== old.correctiveActions ||
        next.environmentalReadings !== old.environmentalReadings
      )
        next.riskAlerts = runRuleBasedRiskEngine(next);
      const snapshot = { at: next.currentTimeIso, compliance: rate(next), risk: score(next) };
      const last = next.history[next.history.length - 1];
      if (
        !last ||
        last.compliance !== snapshot.compliance ||
        last.risk !== snapshot.risk ||
        last.at.slice(0, 10) !== snapshot.at.slice(0, 10)
      )
        next.history = [...next.history.slice(-119), snapshot];
      const actor = old.users.find((u) => u.id === old.currentUserId);
      const log = (
        action: string,
        entityType: AuditLogEntry['entityType'],
        entityId: string,
        details: string,
        previousStatus?: string,
        newStatus?: string,
        mineId?: string,
      ) => {
        next.auditLogs = [
          makeAudit(next, actor ?? null, {
            action,
            entityType,
            entityId,
            details,
            previousStatus,
            newStatus,
            mineId,
          }),
          ...next.auditLogs,
        ];
      };
      if (next.incidents !== old.incidents) {
        for (const i of next.incidents) {
          const before = old.incidents.find((x) => x.id === i.id);
          if (before && i.status !== before.status)
            log(
              'INCIDENT_STATUS_CHANGED',
              'incident',
              i.id,
              i.referenceCode + ' · ' + i.title,
              before.status,
              i.status,
              i.mineId,
            );
        }
      }
      if (old.incidents !== next.incidents)
        for (const d of old.incidents) {
          if (d.isDraft && !next.incidents.some((i) => i.id === d.id))
            log('DRAFT_REMOVED', 'incident', d.id, d.title, 'Draft', 'Removed', d.mineId);
        }
      if (old.attendance !== next.attendance)
        for (const a of next.attendance) {
          const before = old.attendance.find((x) => x.id === a.id);
          if (a !== before)
            log(
              'ATTENDANCE_RECORDED',
              'worker',
              a.workerId,
              a.date + ' · ' + a.shift,
              before?.status,
              a.status,
              a.mineId,
            );
        }
      for (const list of ['workers', 'contractors'] as const)
        if (old[list] !== next[list])
          for (const a of next[list]) {
            const before = old[list].find((x) => x.id === a.id);
            if (before && before !== a)
              log(
                'DIRECTORY_UPDATED',
                list === 'workers' ? 'worker' : 'contractor',
                a.id,
                a.name,
                'status' in before ? before.status : before.inductionStatus,
                'status' in a ? a.status : a.inductionStatus,
              );
          }
      if (old.offlineQueue !== next.offlineQueue) {
        for (const q of next.offlineQueue)
          if (!old.offlineQueue.includes(q))
            log(
              old.offlineQueue.some((o) => o.id === q.id) ? 'QUEUE_EDITED' : 'REPORT_QUEUED',
              'incident',
              q.id,
              q.payload.title,
              undefined,
              'Pending',
              q.payload.mineId,
            );
        for (const q of old.offlineQueue)
          if (
            !next.offlineQueue.includes(q) &&
            !next.offlineQueue.some((o) => o.id === q.id) &&
            !next.incidents.some((i) => i.id === 'inc-sync-' + q.id)
          )
            log('QUEUE_DELETED', 'incident', q.id, q.payload.title, 'Pending', 'Deleted', q.payload.mineId);
      }
      stateRef.current = next;
      setState(next);
      const disk = cloud ? stash(cloud.profile, next) : localPersistenceService.saveState(next);
      disk.catch(() => window.dispatchEvent(new Event('storage-error')));
      const sent = cloud ? cloud.push(old, next) : Promise.resolve();
      sent.catch(() => {}); // CloudSession reports rejected writes and restores the server snapshot.
      return sent;
    },
    [cloud],
  );

  const loginAsRole = useCallback(
    (role: UserRole): User => {
      if (cloud) throw Error('Sign out to change accounts.');
      const match = demoAuth.byRole(stateRef.current.users, role);
      commit((prev) => ({
        ...prev,
        currentUserId: match.id,
        auditLogs: [
          makeAudit(prev, match, {
            action: 'SESSION_LOGIN',
            entityType: 'system',
            entityId: match.id,
            entityRef: match.badgeNumber,
            details: `Signed in as ${match.name} (${match.role}).`,
            mineId: match.assignedMineId,
          }),
          ...prev.auditLogs,
        ],
      }));
      return match;
    },
    [commit],
  );

  const loginWithEmail = useCallback(
    (email: string): User | null => {
      if (cloud) return null;
      const match = demoAuth.byEmail(stateRef.current.users, email);
      if (!match) return null;
      commit((prev) => ({
        ...prev,
        currentUserId: match.id,
        auditLogs: [
          makeAudit(prev, match, {
            action: 'SESSION_LOGIN',
            entityType: 'system',
            entityId: match.id,
            details: match.name,
          }),
          ...prev.auditLogs,
        ],
      }));
      return match;
    },
    [commit],
  );

  const logout = useCallback(() => {
    if (cloud) {
      void cloud.logout();
      return;
    }
    commit((prev) => ({ ...prev, currentUserId: null }));
  }, [commit]);

  const switchRole = useCallback(
    (role: UserRole): User => {
      return loginAsRole(role);
    },
    [loginAsRole],
  );

  const setDemoOffline = useCallback(
    (offline: boolean) => {
      commit((prev) => ({
        ...prev,
        demoOffline: offline,
        auditLogs: [
          makeAudit(prev, currentUser, {
            action: offline ? 'DEMO_OFFLINE_ENABLED' : 'DEMO_OFFLINE_DISABLED',
            entityType: 'system',
            entityId: 'network',
            details: offline
              ? 'Demo offline mode enabled. Field submissions route to IndexedDB queue.'
              : 'Demo offline mode disabled. Connectivity restored for local queue sync.',
          }),
          ...prev.auditLogs,
        ],
      }));
    },
    [commit, currentUser],
  );

  const enqueueOfflineReport = useCallback(
    async (payload: Omit<Incident, 'id' | 'referenceCode' | 'updatedAt'>): Promise<OfflineQueuedReport> => {
      const item: OfflineQueuedReport = {
        id: uid('OFF'),
        localRef: `LOC-${Math.floor(1000 + Math.random() * 9000)}`,
        createdAt: stateRef.current.currentTimeIso,
        updatedAt: stateRef.current.currentTimeIso,
        payload: { ...payload, source: 'offline_sync' },
        syncStatus: 'pending',
      };
      commit((prev) => ({
        ...prev,
        offlineQueue: [item, ...prev.offlineQueue.filter((q) => q.id !== item.id)],
        notifications: [
          makeNotification(prev.currentTimeIso, {
            title: `Queued Offline · ${item.localRef}`,
            message: `${payload.title} saved locally in IndexedDB pending sync.`,
            severity: 'info',
            targetRoles: ['safety_officer', 'corporate_admin'],
            mineId: payload.mineId,
            entityType: 'sync',
            entityId: item.id,
          }),
          ...prev.notifications,
        ],
      }));
      if (cloud) await stash(cloud.profile, stateRef.current);
      return item;
    },
    [commit],
  );

  const updateQueuedReport = useCallback(
    async (id: string, patch: Partial<OfflineQueuedReport['payload']>) => {
      const existing = stateRef.current.offlineQueue.find((q) => q.id === id);
      if (!existing) return;
      const updated: OfflineQueuedReport = {
        ...existing,
        updatedAt: stateRef.current.currentTimeIso,
        payload: { ...existing.payload, ...patch },
      };
      commit((prev) => ({
        ...prev,
        offlineQueue: prev.offlineQueue.map((q) => (q.id === id ? updated : q)),
      }));
    },
    [commit],
  );

  const deleteQueuedReport = useCallback(
    async (id: string) => {
      commit((prev) => ({
        ...prev,
        offlineQueue: prev.offlineQueue.filter((q) => q.id !== id),
      }));
    },
    [commit],
  );

  const sending = useRef(new Set<string>());
  const publish = useCallback(
    async (q: OfflineQueuedReport, online = false) => {
      const id = 'inc-sync-' + q.id;
      if (sending.current.has(id)) return undefined;
      sending.current.add(id);
      try {
        const existing = stateRef.current.incidents.find((i) => i.id === id);
        const inc: Incident = {
          ...q.payload,
          id,
          referenceCode: 'INC-' + q.id.slice(-9),
          updatedAt: new Date().toISOString(),
          isDraft: false,
          source: online ? 'online' : 'offline_sync',
        };
        if (!existing)
          await commit((prev) => ({
            ...prev,
            incidents: [inc, ...prev.incidents],
            auditLogs: [
              makeAudit(prev, currentUser, {
                action: online ? 'INCIDENT_REPORTED' : 'OFFLINE_REPORT_SYNCED',
                entityType: 'incident',
                entityId: id,
                entityRef: inc.referenceCode,
                details: inc.title,
                newStatus: 'Open',
                mineId: inc.mineId,
              }),
              ...prev.auditLogs,
            ],
          }));
        await commit((prev) => ({ ...prev, offlineQueue: prev.offlineQueue.filter((x) => x.id !== q.id) }));
        return existing || inc;
      } catch {
        commit((prev) => ({
          ...prev,
          offlineQueue: prev.offlineQueue.map((x) =>
            x.id === q.id ? { ...x, syncStatus: 'failed' as const } : x,
          ),
        }));
        return undefined;
      } finally {
        sending.current.delete(id);
      }
    },
    [commit, currentUser],
  );
  const createIncident = useCallback(
    async (
      payload: Omit<Incident, 'id' | 'referenceCode' | 'updatedAt'>,
      options?: { forceOnline?: boolean },
    ): Promise<{ incident?: Incident; queued?: OfflineQueuedReport }> => {
      if (cloud && !payload.isDraft) {
        const queued = await enqueueOfflineReport(payload);
        if (!isOnlineEffective) return { queued };
        const incident = await publish(queued, true);
        return incident ? { incident } : { queued };
      }
      if (!isOnlineEffective && !payload.isDraft && !options?.forceOnline) {
        const queued = await enqueueOfflineReport(payload);
        return { queued };
      }
      let created!: Incident;
      commit((prev) => {
        const nextNum =
          Math.max(100, ...prev.incidents.map((i) => Number(i.referenceCode.split('-').pop()) || 0)) + 1;
        created = {
          ...payload,
          id: uid('INC'),
          referenceCode: `INC-2026-${nextNum}`,
          updatedAt: prev.currentTimeIso,
          source: payload.source || 'online',
        };
        const nextIncidents = [created, ...prev.incidents];
        const mine = prev.mines.find((m) => m.id === created.mineId);
        const zone = prev.zones.find((z) => z.id === created.zoneId);
        const nextState: AppState = {
          ...prev,
          incidents: nextIncidents,
          notifications: payload.isDraft
            ? prev.notifications
            : [
                makeNotification(prev.currentTimeIso, {
                  title: `${created.severity.toUpperCase()} Incident · ${created.referenceCode}`,
                  message: `${created.title} at ${mine?.name || created.mineId} (${zone?.name || created.zoneId}).`,
                  severity: created.severity,
                  targetRoles: ['corporate_admin', 'mine_manager', 'regulator', 'safety_officer'],
                  mineId: created.mineId,
                  entityType: 'incident',
                  entityId: created.id,
                }),
                ...prev.notifications,
              ],
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: payload.isDraft ? 'INCIDENT_DRAFT_SAVED' : 'INCIDENT_REPORTED',
              entityType: 'incident',
              entityId: created.id,
              entityRef: created.referenceCode,
              newStatus: created.isDraft ? 'Draft' : created.status,
              details: `${created.title} (${created.category}, ${created.severity}).`,
              mineId: created.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
        if (!payload.isDraft) {
          nextState.riskAlerts = runRuleBasedRiskEngine(nextState);
        }
        return nextState;
      });
      return { incident: created };
    },
    [commit, currentUser, enqueueOfflineReport, isOnlineEffective],
  );

  const syncOfflineQueue = useCallback(async (): Promise<{ synced: number; skipped: number }> => {
    if (!navigator.onLine || stateRef.current.demoOffline) return { synced: 0, skipped: 0 };
    const items = stateRef.current.offlineQueue;
    if (items.length === 0) return { synced: 0, skipped: 0 };

    let synced = 0;
    let skipped = 0;

    if (cloud) {
      for (const q of items) {
        const result = await publish(q);
        if (result) synced++;
        else skipped++;
      }
      return { synced, skipped };
    }
    const existingIds = new Set(stateRef.current.incidents.map((i) => i.id));
    const newIncidents: Incident[] = [];
    const newLogs: AuditLogEntry[] = [];
    const newNotes: AppNotification[] = [];

    for (const item of items) {
      const targetId = `inc-sync-${item.id}`;
      if (existingIds.has(targetId)) {
        skipped++;
        continue;
      }
      const nextNum =
        Math.max(
          100,
          ...stateRef.current.incidents.map((i) => Number(i.referenceCode.split('-').pop()) || 0),
        ) +
        newIncidents.length +
        1;
      const inc: Incident = {
        ...item.payload,
        id: targetId,
        referenceCode: `INC-2026-${nextNum}`,
        source: 'offline_sync',
        isDraft: false,
        updatedAt: stateRef.current.currentTimeIso,
      };
      newIncidents.push(inc);
      existingIds.add(targetId);
      newLogs.push(
        makeAudit(stateRef.current, currentUser, {
          action: 'OFFLINE_REPORT_SYNCED',
          entityType: 'incident',
          entityId: inc.id,
          entityRef: inc.referenceCode,
          newStatus: inc.status,
          details: `Synced queued local report ${item.localRef} from IndexedDB into shared store (local demo sync).`,
          mineId: inc.mineId,
        }),
      );
      newNotes.push(
        makeNotification(stateRef.current.currentTimeIso, {
          title: `Synced · ${inc.referenceCode}`,
          message: `Offline report "${inc.title}" merged into Corporate & Site dashboards.`,
          severity: inc.severity,
          targetRoles: ['corporate_admin', 'mine_manager', 'safety_officer', 'regulator'],
          mineId: inc.mineId,
          entityType: 'incident',
          entityId: inc.id,
        }),
      );
      synced++;
    }

    commit((prev) => {
      const next: AppState = {
        ...prev,
        incidents: [...newIncidents, ...prev.incidents],
        offlineQueue: [],
        notifications: [...newNotes, ...prev.notifications],
        auditLogs: [...newLogs, ...prev.auditLogs],
      };
      next.riskAlerts = runRuleBasedRiskEngine(next);
      return next;
    });

    return { synced, skipped };
  }, [commit, currentUser]);

  const updateIncident = useCallback(
    (id: string, patch: Partial<Incident>) => {
      commit((prev) => {
        const target = prev.incidents.find((i) => i.id === id);
        if (!target) return prev;
        const updated = { ...target, ...patch, updatedAt: prev.currentTimeIso };
        const next: AppState = {
          ...prev,
          incidents: prev.incidents.map((i) => (i.id === id ? updated : i)),
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: patch.isDraft === false && target.isDraft ? 'INCIDENT_REPORTED' : 'INCIDENT_UPDATED',
              entityType: 'incident',
              entityId: id,
              entityRef: target.referenceCode,
              previousStatus: target.status,
              newStatus: updated.status,
              details:
                patch.isDraft === false && target.isDraft
                  ? 'Submitted saved draft incident.'
                  : `Updated incident record fields.`,
              mineId: target.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
        next.riskAlerts = runRuleBasedRiskEngine(next);
        return next;
      });
    },
    [commit, currentUser],
  );

  const deleteDraftIncident = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        incidents: prev.incidents.filter((i) => i.id !== id),
      }));
    },
    [commit],
  );

  const assignCorrectiveAction = useCallback(
    (input: {
      incidentId?: string;
      mineId: string;
      zoneId: string;
      title: string;
      description: string;
      instructions: string;
      department: string;
      assignedToUserId: string;
      priority: Severity;
      dueDate: string;
    }): CorrectiveAction => {
      let created!: CorrectiveAction;
      commit((prev) => {
        const assignee = prev.users.find((u) => u.id === input.assignedToUserId);
        const nextNum = 200 + prev.correctiveActions.length + 1;
        const overdue = new Date(input.dueDate).getTime() < new Date(prev.currentTimeIso).getTime();
        created = {
          id: uid('ACT'),
          referenceCode: cloud ? uid('CAPA') : `CAPA-${nextNum}`,
          incidentId: input.incidentId,
          mineId: input.mineId,
          zoneId: input.zoneId,
          title: input.title,
          description: input.description,
          instructions: input.instructions,
          department: input.department,
          assignedToUserId: input.assignedToUserId,
          assignedToName: assignee?.name || 'Assigned Personnel',
          assignedByName: currentUser?.name || 'Corporate Admin',
          priority: input.priority,
          status: 'Assigned',
          createdAt: prev.currentTimeIso,
          dueDate: input.dueDate,
          overdue,
          escalated: overdue,
          escalatedAt: overdue ? prev.currentTimeIso : undefined,
          progressPercent: 10,
          evidence: [],
        };

        const incidents = input.incidentId
          ? prev.incidents.map((inc) =>
              inc.id === input.incidentId
                ? {
                    ...inc,
                    status: 'Assigned' as const,
                    linkedActionId: created.id,
                    updatedAt: prev.currentTimeIso,
                  }
                : inc,
            )
          : prev.incidents;

        const next: AppState = {
          ...prev,
          incidents,
          correctiveActions: [created, ...prev.correctiveActions],
          notifications: [
            makeNotification(prev.currentTimeIso, {
              title: `Action Assigned · ${created.referenceCode}`,
              message: `${created.title} assigned to ${created.assignedToName} (${created.department}).`,
              severity: created.priority,
              targetRoles: ['mine_manager', 'corporate_admin', 'regulator'],
              mineId: created.mineId,
              entityType: 'action',
              entityId: created.id,
            }),
            ...prev.notifications,
          ],
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: 'ACTION_ASSIGNED',
              entityType: 'action',
              entityId: created.id,
              entityRef: created.referenceCode,
              newStatus: 'Assigned',
              details: `Assigned to ${created.assignedToName}; linked incident ${input.incidentId || 'none'}.`,
              mineId: created.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
        next.riskAlerts = runRuleBasedRiskEngine(next);
        return next;
      });
      return created;
    },
    [commit, currentUser],
  );

  const updateActionStatus = useCallback(
    (
      actionId: string,
      status: ActionStatus,
      extra?: { progressPercent?: number; resolutionNotes?: string },
    ) => {
      commit((prev) => {
        const target = prev.correctiveActions.find((a) => a.id === actionId);
        if (!target) return prev;
        const updated: CorrectiveAction = {
          ...target,
          status,
          progressPercent:
            extra?.progressPercent ??
            (status === 'Open'
              ? 0
              : status === 'Assigned'
                ? 15
                : status === 'In Progress'
                  ? Math.max(target.progressPercent, 45)
                  : 100),
          resolutionNotes: extra?.resolutionNotes ?? target.resolutionNotes,
          startedAt: status === 'In Progress' && !target.startedAt ? prev.currentTimeIso : target.startedAt,
          submittedAt: status === 'Submitted for Approval' ? prev.currentTimeIso : target.submittedAt,
          resolvedAt: status === 'Resolved' ? prev.currentTimeIso : target.resolvedAt,
          overdue: status === 'Resolved' ? false : target.overdue,
        };
        const incidents: Incident[] = target.incidentId
          ? prev.incidents.map((inc) =>
              inc.id === target.incidentId
                ? {
                    ...inc,
                    status,
                    closedAt: status === 'Resolved' ? prev.currentTimeIso : inc.closedAt,
                    updatedAt: prev.currentTimeIso,
                  }
                : inc,
            )
          : prev.incidents;
        const next: AppState = {
          ...prev,
          incidents,
          correctiveActions: prev.correctiveActions.map((a) => (a.id === actionId ? updated : a)),
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: 'ACTION_STATUS_CHANGED',
              entityType: 'action',
              entityId: target.id,
              entityRef: target.referenceCode,
              previousStatus: target.status,
              newStatus: status,
              details: extra?.resolutionNotes || `Progress updated to ${updated.progressPercent}%.`,
              mineId: target.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
        next.riskAlerts = runRuleBasedRiskEngine(next);
        return next;
      });
    },
    [commit, currentUser],
  );

  const addActionEvidence = useCallback(
    (actionId: string, attachment: MediaAttachment) => {
      commit((prev) => ({
        ...prev,
        correctiveActions: prev.correctiveActions.map((a) =>
          a.id === actionId ? { ...a, evidence: [...a.evidence, attachment] } : a,
        ),
        auditLogs: [
          makeAudit(prev, currentUser, {
            action: 'EVIDENCE_UPLOADED',
            entityType: 'action',
            entityId: actionId,
            details: `Uploaded evidence file: ${attachment.name}`,
          }),
          ...prev.auditLogs,
        ],
      }));
    },
    [commit, currentUser],
  );

  const submitActionForApproval = useCallback(
    (actionId: string, resolutionNotes: string, evidence?: MediaAttachment[]) => {
      commit((prev) => {
        const target = prev.correctiveActions.find((a) => a.id === actionId);
        if (!target) return prev;
        const mergedEvidence = evidence ? [...target.evidence, ...evidence] : target.evidence;
        const updated: CorrectiveAction = {
          ...target,
          status: 'Submitted for Approval',
          progressPercent: 100,
          resolutionNotes,
          evidence: mergedEvidence,
          submittedAt: prev.currentTimeIso,
          approvalDecision: undefined,
        };
        const incidents: Incident[] = target.incidentId
          ? prev.incidents.map((inc) =>
              inc.id === target.incidentId
                ? { ...inc, status: 'Submitted for Approval' as const, updatedAt: prev.currentTimeIso }
                : inc,
            )
          : prev.incidents;
        return {
          ...prev,
          incidents,
          correctiveActions: prev.correctiveActions.map((a) => (a.id === actionId ? updated : a)),
          notifications: [
            makeNotification(prev.currentTimeIso, {
              title: `Submitted for Approval · ${target.referenceCode}`,
              message: `${currentUser?.name || 'Mine Manager'} submitted resolution evidence for "${target.title}".`,
              severity: 'high',
              targetRoles: ['corporate_admin', 'regulator'],
              mineId: target.mineId,
              entityType: 'action',
              entityId: target.id,
            }),
            ...prev.notifications,
          ],
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: 'ACTION_SUBMITTED',
              entityType: 'action',
              entityId: target.id,
              entityRef: target.referenceCode,
              previousStatus: target.status,
              newStatus: 'Submitted for Approval',
              details: `Resolution notes submitted with ${mergedEvidence.length} evidence attachment(s).`,
              mineId: target.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [commit, currentUser],
  );

  const reviewAction = useCallback(
    (actionId: string, decision: 'approved' | 'rejected' | 'changes_requested', remarks: string) => {
      commit((prev) => {
        const target = prev.correctiveActions.find((a) => a.id === actionId);
        if (!target) return prev;
        const newStatus: ActionStatus = decision === 'approved' ? 'Resolved' : 'In Progress';
        const updated: CorrectiveAction = {
          ...target,
          status: newStatus,
          overdue: decision === 'approved' ? false : target.overdue,
          resolvedAt: decision === 'approved' ? prev.currentTimeIso : target.resolvedAt,
          progressPercent: decision === 'approved' ? 100 : 65,
          approvalDecision: decision,
          approvalRemarks: remarks,
          reviewedByName: currentUser?.name || 'Reviewer',
          reviewedByRole: currentUser?.role || 'regulator',
          reviewedAt: prev.currentTimeIso,
        };
        const incidents: Incident[] = target.incidentId
          ? prev.incidents.map((inc) =>
              inc.id === target.incidentId
                ? {
                    ...inc,
                    status: decision === 'approved' ? ('Closed' as const) : ('In Progress' as const),
                    closedAt: decision === 'approved' ? prev.currentTimeIso : undefined,
                    regulatorRemarks: remarks,
                    updatedAt: prev.currentTimeIso,
                  }
                : inc,
            )
          : prev.incidents;
        const next: AppState = {
          ...prev,
          incidents,
          correctiveActions: prev.correctiveActions.map((a) => (a.id === actionId ? updated : a)),
          notifications: [
            makeNotification(prev.currentTimeIso, {
              title: `${
                decision === 'approved'
                  ? 'Resolution Approved'
                  : decision === 'rejected'
                    ? 'Resolution Rejected'
                    : 'More Evidence Requested'
              } · ${target.referenceCode}`,
              message: `${currentUser?.name || 'Reviewer'}: ${remarks}`,
              severity: decision === 'approved' ? 'low' : 'high',
              targetRoles: ['corporate_admin', 'mine_manager', 'safety_officer', 'regulator'],
              mineId: target.mineId,
              entityType: 'action',
              entityId: target.id,
            }),
            ...prev.notifications,
          ],
          auditLogs: [
            makeAudit(prev, currentUser, {
              action:
                decision === 'approved'
                  ? 'ACTION_APPROVED'
                  : decision === 'rejected'
                    ? 'ACTION_REJECTED'
                    : 'EVIDENCE_REQUESTED',
              entityType: 'action',
              entityId: target.id,
              entityRef: target.referenceCode,
              previousStatus: target.status,
              newStatus,
              details: remarks,
              mineId: target.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
        next.riskAlerts = runRuleBasedRiskEngine(next);
        return next;
      });
    },
    [commit, currentUser],
  );

  const advanceTimeHours = useCallback(
    (hours: number): { newlyOverdue: number } => {
      let newlyOverdue = 0;
      commit((prev) => {
        const nextTime = new Date(new Date(prev.currentTimeIso).getTime() + hours * 3600_000).toISOString();
        const nextMs = new Date(nextTime).getTime();
        const newNotes: AppNotification[] = [];
        const newLogs: AuditLogEntry[] = [];

        const updatedActions = prev.correctiveActions.map((act) => {
          if (act.status === 'Resolved') return act;
          const isPast = new Date(act.dueDate).getTime() < nextMs;
          if (isPast && !act.overdue) {
            newlyOverdue++;
            newNotes.push(
              makeNotification(nextTime, {
                title: `Auto-Escalated Overdue · ${act.referenceCode}`,
                message: `"${act.title}" exceeded its deadline on the local clock.`,
                severity: 'critical',
                targetRoles: ['corporate_admin', 'mine_manager', 'regulator'],
                mineId: act.mineId,
                entityType: 'action',
                entityId: act.id,
              }),
            );
            newLogs.push({
              id: uid('AUD'),
              timestamp: nextTime,
              actorId: 'system',
              actorName: 'MINEGUARD Escalation Engine',
              actorRole: 'corporate_admin',
              action: 'ACTION_ESCALATED',
              entityType: 'action',
              entityId: act.id,
              entityRef: act.referenceCode,
              previousStatus: act.status,
              newStatus: act.status,
              details: `Deadline breached on local clock. Escalated to Corporate Command.`,
              mineId: act.mineId,
            });
            return { ...act, overdue: true, escalated: true, escalatedAt: nextTime };
          }
          return act;
        });

        const next: AppState = {
          ...prev,
          currentTimeIso: nextTime,
          offsetHours: prev.offsetHours + hours,
          correctiveActions: updatedActions,
          notifications: [...newNotes, ...prev.notifications],
          auditLogs: [
            ...newLogs,
            ...(hours
              ? [
                  {
                    id: uid('AUD'),
                    timestamp: nextTime,
                    actorId: currentUser?.id || 'system',
                    actorName: currentUser?.name || 'Demo Operator',
                    actorRole: currentUser?.role || 'corporate_admin',
                    action: 'DEMO_TIME_ADVANCED' as const,
                    entityType: 'system' as const,
                    entityId: 'clock',
                    details: `Simulated clock advanced by +${hours} hours. ${newlyOverdue} action(s) escalated.`,
                  },
                ]
              : []),
            ...prev.auditLogs,
          ],
        };
        next.riskAlerts = runRuleBasedRiskEngine(next);
        return next;
      });
      return { newlyOverdue };
    },
    [commit, currentUser],
  );

  useEffect(() => {
    if (!ready) return;
    const tick = () => advanceTimeHours(0);
    tick();
    const timer = window.setInterval(tick, 60000);
    return () => clearInterval(timer);
  }, [advanceTimeHours, ready]);

  const runRiskAnalysis = useCallback(() => {
    let totalAlerts = 0;
    let newAlerts = 0;
    commit((prev) => {
      const prevIds = new Set(prev.riskAlerts.map((r) => r.id));
      const computed = runRuleBasedRiskEngine(prev);
      totalAlerts = computed.length;
      newAlerts = computed.filter((r) => !prevIds.has(r.id)).length;
      return {
        ...prev,
        riskAlerts: computed,
        auditLogs: [
          makeAudit(prev, currentUser, {
            action: 'RISK_ANALYSIS_RUN',
            entityType: 'risk',
            entityId: 'engine',
            details: `Rule-based risk engine evaluated 4 deterministic rules: ${totalAlerts} alert(s) active (${newAlerts} newly detected).`,
          }),
          ...prev.auditLogs,
        ],
      };
    });
    return { totalAlerts, newAlerts };
  }, [commit, currentUser]);

  const acknowledgeRiskAlert = useCallback(
    (alertId: string) => {
      commit((prev) => ({
        ...prev,
        riskAlerts: prev.riskAlerts.map((a) =>
          a.id === alertId ? { ...a, acknowledged: true, acknowledgedBy: currentUser?.name || 'Admin' } : a,
        ),
        auditLogs: [
          makeAudit(prev, currentUser, {
            action: 'RISK_ALERT_ACKNOWLEDGED',
            entityType: 'risk',
            entityId: alertId,
            details: `Acknowledged risk alert ${alertId}.`,
          }),
          ...prev.auditLogs,
        ],
      }));
    },
    [commit, currentUser],
  );

  const simulateRecurringViolation = useCallback(() => {
    const zone = stateRef.current.zones.find((z) => z.id === 'zn-tlc-a') || stateRef.current.zones[0];
    const titles = [
      'Unbuckled safety harness at ramp dispatch bay',
      'Worker missing reflective vest during night shift swap',
      'Respirator absent near dry haul transfer corner',
    ];
    commit((prev) => {
      const baseMs = new Date(prev.currentTimeIso).getTime();
      const added: Incident[] = titles.map((t, idx) => ({
        id: uid('SIM'),
        referenceCode: `INC-2026-${Math.max(100, ...prev.incidents.map((i) => Number(i.referenceCode.split('-').pop()) || 0)) + idx + 1}`,
        mineId: zone.mineId,
        zoneId: zone.id,
        title: t,
        description: `Simulated recurring PPE violation #${idx + 1} injected to demonstrate deterministic Rule 01 cluster detection.`,
        category: 'PPE Non-Compliance' as ViolationCategory,
        severity: idx === 0 ? 'high' : 'medium',
        status: 'Open',
        reportedByUserId: currentUser?.id || 'usr-so',
        reportedByName: currentUser?.name || 'Meera Das',
        reportedByRole: currentUser?.role || 'safety_officer',
        reportedAt: new Date(baseMs - (idx * 18 + 2) * 3600_000).toISOString(),
        lat: zone.lat + (idx - 1) * 0.0005,
        lng: zone.lng + (idx - 1) * 0.0005,
        gpsSource: 'zone_default',
        immediateAction: 'Simulated supervisor notice logged.',
        attachments: [],
        source: 'simulated',
        updatedAt: prev.currentTimeIso,
      }));
      const next: AppState = {
        ...prev,
        incidents: [...added, ...prev.incidents],
        notifications: [
          makeNotification(prev.currentTimeIso, {
            title: `Recurring Violation Pattern · ${zone.name}`,
            message: `3 simulated PPE incidents added inside ${zone.name} within 7 days. Risk Engine triggered.`,
            severity: 'critical',
            targetRoles: ['corporate_admin', 'mine_manager', 'safety_officer', 'regulator'],
            mineId: zone.mineId,
            entityType: 'risk',
          }),
          ...prev.notifications,
        ],
        auditLogs: [
          makeAudit(prev, currentUser, {
            action: 'SIM_RECURRING_VIOLATION',
            entityType: 'incident',
            entityId: zone.id,
            details: `Injected 3 recurring PPE non-compliance events in ${zone.name}.`,
            mineId: zone.mineId,
          }),
          ...prev.auditLogs,
        ],
      };
      next.riskAlerts = runRuleBasedRiskEngine(next);
      return next;
    });
    return { count: 3, zoneName: zone.name };
  }, [commit, currentUser]);

  const addEnvironmentalReading = useCallback(
    (reading: Omit<EnvironmentalReading, 'id' | 'status'>): EnvironmentalReading => {
      const temp: EnvironmentalReading = {
        ...reading,
        recordedAt: new Date(Date.now() + stateRef.current.offsetHours * 3600000).toISOString(),
        id: uid('ENV'),
        status: 'Normal',
      };
      const check = isEnvBreach(temp);
      temp.status = check.status;
      commit((prev) => {
        const next: AppState = {
          ...prev,
          environmentalReadings: [temp, ...prev.environmentalReadings],
          notifications:
            check.status === 'Breach'
              ? [
                  makeNotification(prev.currentTimeIso, {
                    title: `Environmental Breach Detected`,
                    message: `${check.reasons[0] || 'Statutory parameter exceeded'}.`,
                    severity: 'critical',
                    targetRoles: ['corporate_admin', 'mine_manager', 'regulator'],
                    mineId: temp.mineId,
                    entityType: 'environment',
                    entityId: temp.id,
                  }),
                  ...prev.notifications,
                ]
              : prev.notifications,
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: temp.source === 'anomaly_sim' ? 'ENV_ANOMALY_SIMULATED' : 'ENV_READING_RECORDED',
              entityType: 'environment',
              entityId: temp.id,
              newStatus: temp.status,
              details: `PM2.5 ${temp.pm25}, PM10 ${temp.pm10}, pH ${temp.waterPh}, Noise ${temp.noiseDb} dB, Temp ${temp.temperatureC}°C.`,
              mineId: temp.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
        next.riskAlerts = runRuleBasedRiskEngine(next);
        return next;
      });
      return temp;
    },
    [commit, currentUser],
  );

  const simulateEnvironmentalAnomaly = useCallback(
    (mineId?: string) => {
      const targetMine = mineId || 'mine-jhr';
      const zone = stateRef.current.zones.find((z) => z.mineId === targetMine) || stateRef.current.zones[0];
      return addEnvironmentalReading({
        mineId: zone.mineId,
        zoneId: zone.id,
        recordedAt: stateRef.current.currentTimeIso,
        pm25: Number((88 + Math.random() * 24).toFixed(1)),
        pm10: Number((142 + Math.random() * 35).toFixed(1)),
        waterPh: Number((5.2 + Math.random() * 0.6).toFixed(2)),
        noiseDb: Number((82 + Math.random() * 8).toFixed(1)),
        temperatureC: Number((43 + Math.random() * 3).toFixed(1)),
        source: 'anomaly_sim',
        notes: 'Simulated multi-parameter anomaly breach for prototype risk engine verification.',
      });
    },
    [addEnvironmentalReading],
  );

  const addComplianceRecord = useCallback(
    (record: Omit<ComplianceRecord, 'id' | 'referenceCode'>): ComplianceRecord => {
      let created!: ComplianceRecord;
      commit((prev) => {
        created = {
          ...record,
          id: uid('CMP'),
          referenceCode: cloud
            ? uid('CMP')
            : `CMP-${String(prev.complianceRecords.length + 1).padStart(2, '0')}`,
        };
        return {
          ...prev,
          complianceRecords: [created, ...prev.complianceRecords],
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: 'COMPLIANCE_RECORD_ADDED',
              entityType: 'compliance',
              entityId: created.id,
              entityRef: created.referenceCode,
              newStatus: created.status,
              details: `Added statutory record: ${created.title} (${created.statute}).`,
              mineId: created.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
      });
      return created;
    },
    [commit, currentUser],
  );

  const updateComplianceRecord = useCallback(
    (id: string, patch: Partial<ComplianceRecord>) => {
      commit((prev) => {
        const target = prev.complianceRecords.find((c) => c.id === id);
        if (!target) return prev;
        return {
          ...prev,
          complianceRecords: prev.complianceRecords.map((c) => (c.id === id ? { ...c, ...patch } : c)),
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: 'COMPLIANCE_RECORD_UPDATED',
              entityType: 'compliance',
              entityId: id,
              entityRef: target.referenceCode,
              previousStatus: target.status,
              newStatus: patch.status || target.status,
              details: `Updated compliance record ${target.title}.`,
              mineId: target.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [commit, currentUser],
  );

  const verifyComplianceRecord = useCallback(
    (id: string, decision: 'Compliant' | 'Non-Compliant', remarks?: string) => {
      commit((prev) => {
        const target = prev.complianceRecords.find((c) => c.id === id);
        if (!target) return prev;
        return {
          ...prev,
          documents: prev.documents.map((d) =>
            target.documentIds.includes(d.id)
              ? { ...d, verificationStatus: decision === 'Compliant' ? 'Verified' : 'Rejected' }
              : d,
          ),
          complianceRecords: prev.complianceRecords.map((c) =>
            c.id === id
              ? {
                  ...c,
                  status: decision,
                  lastVerifiedDate: prev.currentTimeIso,
                  remarks: remarks ?? c.remarks,
                }
              : c,
          ),
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: decision === 'Compliant' ? 'COMPLIANCE_APPROVED' : 'COMPLIANCE_REJECTED',
              entityType: 'compliance',
              entityId: id,
              entityRef: target.referenceCode,
              previousStatus: target.status,
              newStatus: decision,
              details: remarks || `Marked ${decision} during statutory review.`,
              mineId: target.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
      });
    },
    [commit, currentUser],
  );

  const addDocument = useCallback(
    (doc: Omit<ComplianceDocument, 'id' | 'uploadedAt'>): ComplianceDocument => {
      let created!: ComplianceDocument;
      commit((prev) => {
        created = { ...doc, id: uid('DOC'), uploadedAt: prev.currentTimeIso };
        return {
          ...prev,
          documents: [created, ...prev.documents],
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: 'DOCUMENT_UPLOADED',
              entityType: 'document',
              entityId: created.id,
              details: `Stored document "${created.title}" (${created.category}).`,
              mineId: created.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
      });
      return created;
    },
    [commit, currentUser],
  );

  const createInspection = useCallback(
    (inspection: Omit<Inspection, 'id' | 'referenceCode'>): Inspection => {
      let created!: Inspection;
      commit((prev) => {
        created = {
          ...inspection,
          id: uid('ISP'),
          referenceCode: cloud ? uid('ISP') : `ISP-2026-${300 + prev.inspections.length + 1}`,
        };
        return {
          ...prev,
          inspections: [created, ...prev.inspections],
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: 'INSPECTION_RECORDED',
              entityType: 'inspection',
              entityId: created.id,
              entityRef: created.referenceCode,
              newStatus: created.status,
              details: `${created.type} inspection logged (score ${created.score}%).`,
              mineId: created.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
      });
      return created;
    },
    [commit, currentUser],
  );

  const addContractor = useCallback(
    (c: Omit<Contractor, 'id'>): Contractor => {
      let created!: Contractor;
      commit((prev) => {
        created = { ...c, id: uid('CON') };
        return {
          ...prev,
          contractors: [created, ...prev.contractors],
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: 'CONTRACTOR_ADDED',
              entityType: 'contractor',
              entityId: created.id,
              details: `Registered contractor ${created.name} (${created.registrationNo}).`,
            }),
            ...prev.auditLogs,
          ],
        };
      });
      return created;
    },
    [commit, currentUser],
  );

  const updateContractor = useCallback(
    (id: string, patch: Partial<Contractor>) => {
      commit((prev) => ({
        ...prev,
        contractors: prev.contractors.map((c) => (c.id === id ? { ...c, ...patch } : c)),
      }));
    },
    [commit],
  );

  const addWorker = useCallback(
    (w: Omit<Worker, 'id'>): Worker => {
      let created!: Worker;
      commit((prev) => {
        created = { ...w, id: uid('WRK') };
        return {
          ...prev,
          workers: [created, ...prev.workers],
          auditLogs: [
            makeAudit(prev, currentUser, {
              action: 'WORKER_ADDED',
              entityType: 'worker',
              entityId: created.id,
              details: `Registered worker ${created.name} (${created.employeeCode}).`,
              mineId: created.mineId,
            }),
            ...prev.auditLogs,
          ],
        };
      });
      return created;
    },
    [commit, currentUser],
  );

  const updateWorker = useCallback(
    (id: string, patch: Partial<Worker>) => {
      commit((prev) => ({
        ...prev,
        workers: prev.workers.map((w) => (w.id === id ? { ...w, ...patch } : w)),
      }));
    },
    [commit],
  );

  const markAttendance = useCallback(
    (rec: Omit<AttendanceRecord, 'id'>) => {
      commit((prev) => {
        const existingIdx = prev.attendance.findIndex(
          (a) => a.workerId === rec.workerId && a.date === rec.date,
        );
        const nextAttendance = [...prev.attendance];
        if (existingIdx >= 0) {
          nextAttendance[existingIdx] = { ...nextAttendance[existingIdx], ...rec };
        } else {
          nextAttendance.unshift({ ...rec, id: uid('ATT') });
        }
        return { ...prev, attendance: nextAttendance };
      });
    },
    [commit],
  );

  const markNotificationRead = useCallback(
    (id: string) => {
      commit((prev) => ({
        ...prev,
        notifications: prev.notifications.map((n) => (n.id === id ? { ...n, read: true } : n)),
      }));
    },
    [commit],
  );

  const markAllNotificationsRead = useCallback(() => {
    commit((prev) => ({
      ...prev,
      notifications: prev.notifications.map((n) =>
        n.targetRoles.includes(prev.users.find((u) => u.id === prev.currentUserId)!.role)
          ? { ...n, read: true }
          : n,
      ),
    }));
  }, [commit]);

  const resetDemoData = useCallback(async () => {
    if (cloud) return;
    const fresh = createSeedState();
    fresh.history.push({ at: fresh.currentTimeIso, compliance: rate(fresh), risk: score(fresh) });
    fresh.currentUserId = stateRef.current.currentUserId;
    stateRef.current = fresh;
    setState(fresh);
    await localPersistenceService.saveState(fresh);
  }, []);

  const metrics = useMemo<DerivedMetrics>(() => {
    const complianceRate = rate(state);

    const activeIncidents = state.incidents.filter(
      (i) => !i.isDraft && i.status !== 'Resolved' && i.status !== 'Closed',
    ).length;
    const criticalIncidents = state.incidents.filter(
      (i) => !i.isDraft && i.severity === 'critical' && i.status !== 'Closed' && i.status !== 'Resolved',
    ).length;

    const criticalZones = new Set<string>();
    state.incidents.forEach((i) => {
      if (!i.isDraft && i.severity === 'critical' && !['Resolved', 'Closed'].includes(i.status))
        criticalZones.add(i.zoneId);
    });
    state.zones.forEach((z) => {
      if (z.riskTier === 'Critical') criticalZones.add(z.id);
    });
    state.riskAlerts.forEach((r) => {
      if (r.severity === 'critical' && r.zoneId) criticalZones.add(r.zoneId);
    });

    const overdueActions = state.correctiveActions.filter(
      (a) =>
        a.status !== 'Resolved' &&
        (a.overdue || new Date(a.dueDate).getTime() < new Date(state.currentTimeIso).getTime()),
    ).length;

    const pendingApprovals = state.correctiveActions.filter(
      (a) => a.status === 'Submitted for Approval',
    ).length;

    const envBreaches = state.riskAlerts.filter((a) => a.ruleId === 'ENV_THRESHOLD_BREACH').length;
    const presentToday = state.attendance.filter(
      (a) => a.status === 'Present' && a.date === new Date(state.currentTimeIso).toLocaleDateString('sv-SE'),
    ).length;

    return {
      complianceRate,
      activeIncidents,
      criticalIncidents,
      criticalRiskZones: criticalZones.size,
      overdueActions,
      pendingApprovals,
      unackAlerts: state.riskAlerts.filter((a) => !a.acknowledged).length,
      totalWorkers: state.workers.length,
      presentToday,
      envBreaches,
      offlinePendingCount: state.offlineQueue.length,
    };
  }, [state]);

  if (!ready)
    return (
      <div className="p-12 font-mono text-sm">
        MINEGUARD / Loading shared records…{' '}
        <button className="link" onClick={logout}>
          Sign out
        </button>
      </div>
    );
  const value: AppContextValue = {
    cloud,
    linkStatus,
    syncError,
    state,
    currentUser,
    isOnlineEffective,
    browserOnline,
    metrics,
    loginAsRole,
    loginWithEmail,
    logout,
    switchRole,
    setDemoOffline,
    enqueueOfflineReport,
    updateQueuedReport,
    deleteQueuedReport,
    syncOfflineQueue,
    createIncident,
    updateIncident,
    deleteDraftIncident,
    assignCorrectiveAction,
    updateActionStatus,
    addActionEvidence,
    submitActionForApproval,
    reviewAction,
    advanceTimeHours,
    runRiskAnalysis,
    acknowledgeRiskAlert,
    simulateRecurringViolation,
    simulateEnvironmentalAnomaly,
    addEnvironmentalReading,
    addComplianceRecord,
    updateComplianceRecord,
    verifyComplianceRecord,
    addDocument,
    createInspection,
    addContractor,
    updateContractor,
    addWorker,
    updateWorker,
    markAttendance,
    markNotificationRead,
    markAllNotificationsRead,
    resetDemoData,
  };

  return <AppContext.Provider value={value}>{children}</AppContext.Provider>;
}

export function useApp() {
  const ctx = useContext(AppContext);
  if (!ctx) throw new Error('useApp must be used inside AppProvider');
  return ctx;
}
