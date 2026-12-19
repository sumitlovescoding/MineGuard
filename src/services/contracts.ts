import type {
  AppState,
  ComplianceDocument,
  ComplianceRecord,
  CorrectiveAction,
  Incident,
} from '../types/models';

// Browser-only practice persistence. CloudSession handles Firebase workspaces.
export interface PersistenceService {
  loadState(): Promise<AppState | null>;
  saveState(state: AppState): Promise<void>;
  resetState(): Promise<void>;
}

export interface IncidentService {
  list(incidents: Incident[]): Incident[];
  createReference(nextIndex: number): string;
}

export interface ActionService {
  createReference(nextIndex: number): string;
  computeOverdue(action: CorrectiveAction, nowIso: string): boolean;
}

export interface ComplianceService {
  createReference(nextIndex: number): string;
  exportCsv(records: ComplianceRecord[]): string;
}

export interface DocumentStorageService {
  saveAttachment(doc: ComplianceDocument): Promise<ComplianceDocument>;
}
