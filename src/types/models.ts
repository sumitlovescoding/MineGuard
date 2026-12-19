export type UserRole = 'corporate_admin' | 'mine_manager' | 'safety_officer' | 'regulator';

export type Severity = 'low' | 'medium' | 'high' | 'critical';

export type IncidentStatus =
  'Open' | 'Assigned' | 'In Progress' | 'Submitted for Approval' | 'Resolved' | 'Closed';

export type ActionStatus = 'Open' | 'Assigned' | 'In Progress' | 'Submitted for Approval' | 'Resolved';

export type ViolationCategory =
  | 'PPE Non-Compliance'
  | 'Slope Stability'
  | 'Ventilation & Gas'
  | 'Haul Road Traffic'
  | 'Blasting Protocol'
  | 'Electrical Safety'
  | 'Conveyor Guarding'
  | 'Water Discharge'
  | 'Dust Suppression'
  | 'Contractor Induction';

export interface User {
  id: string;
  name: string;
  email: string;
  role: UserRole;
  title: string;
  department: string;
  assignedMineId?: string; // for mine_manager & safety_officer
  badgeNumber: string;
  phone: string;
  avatarInitials: string;
}

export interface Subsidiary {
  id: string;
  name: string;
  code: string;
  headquarters: string;
  region: string;
}

export interface MineSite {
  id: string;
  subsidiaryId: string;
  code: string;
  name: string;
  region: string;
  state: string;
  type: 'Open-Cast' | 'Underground' | 'Mixed';
  lat: number;
  lng: number;
  annualCapacityMT: number;
  activeWorkers: number;
  safetyRating: number; // 0-100
  lastInspectionDate: string;
  nextStatutoryAuditDate: string;
  managerId: string;
  status: 'Operational' | 'Elevated Watch' | 'Restricted Zone';
  description: string;
  heroImage: string;
}

export interface OperationalZone {
  id: string;
  mineId: string;
  code: string;
  name: string;
  type:
    | 'Pit Bench'
    | 'Haul Road'
    | 'Processing Plant'
    | 'Conveyor'
    | 'Siding'
    | 'Tailings'
    | 'Substation'
    | 'Shaft';
  riskTier: 'Low' | 'Moderate' | 'Elevated' | 'Critical';
  lat: number;
  lng: number;
  activeShiftHeadcount: number;
}

export interface MediaAttachment {
  id: string;
  name: string;
  mimeType: string;
  dataUrl: string; // base64 or local path
  capturedAt: string;
  sizeBytes?: number;
}

export interface Incident {
  id: string;
  referenceCode: string;
  mineId: string;
  zoneId: string;
  title: string;
  description: string;
  category: ViolationCategory;
  severity: Severity;
  status: IncidentStatus;
  reportedByUserId: string;
  reportedByName: string;
  reportedByRole: UserRole;
  reportedAt: string;
  lat: number;
  lng: number;
  gpsSource: 'browser_gps' | 'manual' | 'zone_default';
  immediateAction: string;
  attachments: MediaAttachment[];
  linkedActionId?: string;
  isDraft?: boolean;
  source?: 'online' | 'offline_sync' | 'simulated' | 'seed';
  updatedAt: string;
  closedAt?: string;
  regulatorRemarks?: string;
}

export interface InspectionChecklistItem {
  id: string;
  label: string;
  category: 'Safety' | 'Environmental' | 'Equipment' | 'Documentation';
  status: 'Pass' | 'Fail' | 'Observation' | 'NA';
  notes?: string;
}

export interface Inspection {
  id: string;
  referenceCode: string;
  mineId: string;
  zoneId: string;
  inspectorId: string;
  inspectorName: string;
  type: 'Daily Shift' | 'Weekly Statutory' | 'DGMS Readiness' | 'Environmental' | 'Equipment';
  scheduledDate: string;
  completedDate?: string;
  status: 'Scheduled' | 'In Progress' | 'Completed' | 'Flagged';
  score: number;
  findingsCount: number;
  checklist: InspectionChecklistItem[];
  summary: string;
  lat?: number;
  lng?: number;
}

export interface CorrectiveAction {
  id: string;
  referenceCode: string;
  incidentId?: string;
  mineId: string;
  zoneId: string;
  title: string;
  description: string;
  instructions: string;
  department: string;
  assignedToUserId: string;
  assignedToName: string;
  assignedByName: string;
  priority: Severity;
  status: ActionStatus;
  createdAt: string;
  dueDate: string;
  startedAt?: string;
  submittedAt?: string;
  resolvedAt?: string;
  overdue: boolean;
  escalated: boolean;
  escalatedAt?: string;
  progressPercent: number;
  resolutionNotes?: string;
  evidence: MediaAttachment[];
  approvalDecision?: 'approved' | 'rejected' | 'changes_requested';
  approvalRemarks?: string;
  reviewedByName?: string;
  reviewedByRole?: UserRole;
  reviewedAt?: string;
}

export interface ComplianceRecord {
  id: string;
  referenceCode: string;
  mineId: string;
  category: 'Safety' | 'Environmental' | 'Labour';
  statute: string; // e.g., CMR 2017 Reg. 106, EPA 1986
  title: string;
  description: string;
  responsibleOfficer: string;
  dueDate: string;
  lastVerifiedDate?: string;
  status: 'Compliant' | 'Pending Review' | 'Due Soon' | 'Non-Compliant' | 'Expired';
  documentIds: string[];
  extractedFromOCR?: boolean;
  remarks?: string;
}

export interface EnvironmentalReading {
  id: string;
  mineId: string;
  zoneId: string;
  recordedAt: string;
  pm25: number; // µg/m³ (threshold 60)
  pm10: number; // µg/m³ (threshold 100)
  waterPh: number; // pH (threshold 6.5 - 8.5)
  noiseDb: number; // dB(A) (threshold 75)
  temperatureC: number; // °C (threshold 42)
  source: 'sensor_sim' | 'manual' | 'anomaly_sim';
  status: 'Normal' | 'Watch' | 'Breach';
  notes?: string;
}

export interface Contractor {
  id: string;
  name: string;
  registrationNo: string;
  trade: string;
  mineIds: string[];
  contactPerson: string;
  phone: string;
  email: string;
  licenseExpiry: string;
  safetyScore: number;
  status: 'Active' | 'Probation' | 'Suspended';
}

export interface Worker {
  id: string;
  contractorId: string;
  mineId: string;
  name: string;
  employeeCode: string;
  role: string;
  shift: 'Morning' | 'Afternoon' | 'Night';
  inductionStatus: 'Valid' | 'Expiring Soon' | 'Expired' | 'Pending';
  trainingDate: string;
  medicalValidUntil: string;
  ppeVerified: boolean;
}

export interface AttendanceRecord {
  id: string;
  workerId: string;
  mineId: string;
  date: string; // YYYY-MM-DD
  shift: 'Morning' | 'Afternoon' | 'Night';
  status: 'Present' | 'Absent' | 'On Leave' | 'Restricted';
  checkInTime?: string;
  ppeCheckPassed: boolean;
}

export interface ComplianceDocument {
  id: string;
  title: string;
  mineId: string;
  category:
    | 'Statutory Permit'
    | 'Inspection Report'
    | 'Evidence Photo'
    | 'OCR Scan'
    | 'Environmental Cert'
    | 'Training Record';
  fileName: string;
  mimeType: string;
  uploadedBy: string;
  uploadedAt: string;
  sizeLabel: string;
  dataUrl?: string;
  extractedText?: string;
  verificationStatus: 'Verified' | 'Pending' | 'Rejected';
}

export interface RiskAlert {
  id: string;
  referenceCode: string;
  mineId: string;
  zoneId?: string;
  ruleId: 'RECURRING_ZONE_VIOLATION' | 'UNRESOLVED_REPEAT' | 'OVERDUE_CLUSTER' | 'ENV_THRESHOLD_BREACH';
  ruleLabel: string;
  title: string;
  explanation: string;
  severity: Severity;
  contributingIncidentIds: string[];
  contributingActionIds: string[];
  contributingReadingIds: string[];
  recommendedAction: string;
  detectedAt: string;
  acknowledged: boolean;
  acknowledgedBy?: string;
}

export interface AppNotification {
  id: string;
  title: string;
  message: string;
  severity: Severity | 'info';
  targetRoles: UserRole[];
  mineId?: string;
  entityType?: 'incident' | 'action' | 'compliance' | 'risk' | 'environment' | 'sync';
  entityId?: string;
  createdAt: string;
  read: boolean;
}

export interface AuditLogEntry {
  id: string;
  timestamp: string;
  actorId: string;
  actorName: string;
  actorRole: UserRole;
  action: string;
  entityType:
    | 'incident'
    | 'action'
    | 'compliance'
    | 'inspection'
    | 'environment'
    | 'contractor'
    | 'worker'
    | 'risk'
    | 'document'
    | 'system';
  entityId: string;
  entityRef?: string;
  previousStatus?: string;
  newStatus?: string;
  details: string;
  mineId?: string;
}

export interface OfflineQueuedReport {
  id: string;
  localRef: string;
  createdAt: string;
  updatedAt: string;
  payload: Omit<Incident, 'id' | 'referenceCode' | 'updatedAt'>;
  syncStatus: 'pending' | 'syncing' | 'failed';
  errorMessage?: string;
}

export interface AppState {
  version: number;
  offsetHours: number;
  history: { at: string; compliance: number; risk: number }[];
  currentTimeIso: string; // Supports Demo Time Advance
  demoOffline: boolean;
  currentUserId: string | null;
  subsidiaries: Subsidiary[];
  users: User[];
  mines: MineSite[];
  zones: OperationalZone[];
  incidents: Incident[];
  inspections: Inspection[];
  correctiveActions: CorrectiveAction[];
  complianceRecords: ComplianceRecord[];
  environmentalReadings: EnvironmentalReading[];
  contractors: Contractor[];
  workers: Worker[];
  attendance: AttendanceRecord[];
  documents: ComplianceDocument[];
  riskAlerts: RiskAlert[];
  notifications: AppNotification[];
  auditLogs: AuditLogEntry[];
  offlineQueue: OfflineQueuedReport[];
}

export interface ThresholdConfig {
  pm25Max: number;
  pm10Max: number;
  waterPhMin: number;
  waterPhMax: number;
  noiseDbMax: number;
  temperatureCMax: number;
}

export const ENV_THRESHOLDS: ThresholdConfig = {
  pm25Max: 60,
  pm10Max: 100,
  waterPhMin: 6.5,
  waterPhMax: 8.5,
  noiseDbMax: 75,
  temperatureCMax: 42,
};

export const ROLE_META: Record<
  UserRole,
  { label: string; shortLabel: string; homePath: string; description: string; badge: string }
> = {
  corporate_admin: {
    label: 'Corporate Admin',
    shortLabel: 'Corporate',
    homePath: '/command',
    description:
      'Monitors all mines, assigns corrective actions, manages compliance, and approves resolutions.',
    badge: 'HQ-CMD',
  },
  mine_manager: {
    label: 'Mine Manager',
    shortLabel: 'Manager',
    homePath: '/manager',
    description:
      'Oversees assigned site operations, drives corrective action execution, and submits evidence.',
    badge: 'SITE-MGR',
  },
  safety_officer: {
    label: 'Safety Officer',
    shortLabel: 'Field Safety',
    homePath: '/safety',
    description:
      'Executes field inspections, logs GPS-tagged incidents with camera evidence, and works offline.',
    badge: 'FLD-SO',
  },
  regulator: {
    label: 'Regulator / Auditor',
    shortLabel: 'Regulator',
    homePath: '/regulator',
    description:
      'Audits statutory compliance, inspects submitted evidence, approves or rejects closures, and reviews audit trails.',
    badge: 'DGMS-AUD',
  },
};
