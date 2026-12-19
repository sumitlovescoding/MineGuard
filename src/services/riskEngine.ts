import { ENV_THRESHOLDS, type AppState, type EnvironmentalReading, type RiskAlert } from '../types/models';

const MS_DAY = 86_400_000;

export function isEnvBreach(reading: EnvironmentalReading): {
  status: 'Normal' | 'Watch' | 'Breach';
  reasons: string[];
} {
  const reasons: string[] = [];
  let watch = false;

  if (reading.pm25 > ENV_THRESHOLDS.pm25Max) {
    reasons.push(`PM2.5 ${reading.pm25.toFixed(1)} µg/m³ exceeds limit (${ENV_THRESHOLDS.pm25Max})`);
  } else if (reading.pm25 > ENV_THRESHOLDS.pm25Max * 0.85) {
    watch = true;
  }

  if (reading.pm10 > ENV_THRESHOLDS.pm10Max) {
    reasons.push(`PM10 ${reading.pm10.toFixed(1)} µg/m³ exceeds limit (${ENV_THRESHOLDS.pm10Max})`);
  } else if (reading.pm10 > ENV_THRESHOLDS.pm10Max * 0.85) {
    watch = true;
  }

  if (reading.waterPh < ENV_THRESHOLDS.waterPhMin || reading.waterPh > ENV_THRESHOLDS.waterPhMax) {
    reasons.push(
      `Water pH ${reading.waterPh.toFixed(2)} outside range (${ENV_THRESHOLDS.waterPhMin}–${ENV_THRESHOLDS.waterPhMax})`,
    );
  } else if (reading.waterPh < 6.7 || reading.waterPh > 8.3) {
    watch = true;
  }

  if (reading.noiseDb > ENV_THRESHOLDS.noiseDbMax) {
    reasons.push(`Noise ${reading.noiseDb.toFixed(1)} dB(A) exceeds limit (${ENV_THRESHOLDS.noiseDbMax})`);
  } else if (reading.noiseDb > ENV_THRESHOLDS.noiseDbMax * 0.92) {
    watch = true;
  }

  if (reading.temperatureC > ENV_THRESHOLDS.temperatureCMax) {
    reasons.push(
      `Ambient temp ${reading.temperatureC.toFixed(1)} °C exceeds limit (${ENV_THRESHOLDS.temperatureCMax})`,
    );
  } else if (reading.temperatureC > ENV_THRESHOLDS.temperatureCMax - 3) {
    watch = true;
  }

  if (reasons.length > 0) return { status: 'Breach', reasons };
  if (watch) return { status: 'Watch', reasons: [] };
  return { status: 'Normal', reasons: [] };
}

/**
 * Transparent rule-based prototype risk engine (NOT a trained ML model).
 * Evaluates four deterministic governance rules across the shared frontend dataset.
 */
export function runRuleBasedRiskEngine(state: AppState): RiskAlert[] {
  const nowMs = new Date(state.currentTimeIso).getTime();
  const alerts: RiskAlert[] = [];
  const pushAlert = (
    ruleId: RiskAlert['ruleId'],
    mineId: string,
    zoneId: string | undefined,
    data: Omit<
      RiskAlert,
      | 'id'
      | 'referenceCode'
      | 'ruleId'
      | 'mineId'
      | 'zoneId'
      | 'detectedAt'
      | 'acknowledged'
      | 'acknowledgedBy'
    >,
  ) => {
    const key = `${ruleId}:${mineId}:${zoneId || 'ALL'}`;
    const id = key + '-' + (ruleId === 'RECURRING_ZONE_VIOLATION' ? data.title : '');
    const before = state.riskAlerts.find((r) => r.id === id);
    const unchanged =
      before &&
      JSON.stringify([
        before.contributingIncidentIds,
        before.contributingActionIds,
        before.contributingReadingIds,
      ]) ===
        JSON.stringify([
          data.contributingIncidentIds,
          data.contributingActionIds,
          data.contributingReadingIds,
        ]);
    const ack = unchanged ? before : undefined;
    alerts.push({
      id,
      referenceCode: `RSK-${String(alerts.length + 1).padStart(3, '0')}`,
      ruleId,
      mineId,
      zoneId,
      detectedAt: ack?.detectedAt ?? state.currentTimeIso,
      acknowledged: ack?.acknowledged ?? false,
      acknowledgedBy: ack?.acknowledgedBy,
      ...data,
    });
  };

  // Rule 1: 3 or more similar violations in the same zone within 7 days
  const byZoneCategory = new Map<string, typeof state.incidents>();
  for (const inc of state.incidents) {
    if (inc.isDraft) continue;
    const ageDays = (nowMs - new Date(inc.reportedAt).getTime()) / MS_DAY;
    if (ageDays >= 0 && ageDays <= 7) {
      const k = `${inc.mineId}::${inc.zoneId}::${inc.category}`;
      const list = byZoneCategory.get(k) || [];
      list.push(inc);
      byZoneCategory.set(k, list);
    }
  }
  byZoneCategory.forEach((group, key) => {
    if (group.length >= 3) {
      const [mineId, zoneId, category] = key.split('::');
      const zone = state.zones.find((z) => z.id === zoneId);
      const mine = state.mines.find((m) => m.id === mineId);
      pushAlert('RECURRING_ZONE_VIOLATION', mineId, zoneId, {
        ruleLabel: 'Rule 01 · ≥3 Similar / 7 Days',
        title: `Recurring ${category} cluster in ${zone?.name || zoneId}`,
        explanation: `${group.length} ${category} incidents logged inside ${zone?.name || zoneId} (${mine?.code || mineId}) within the trailing 7-day window. Deterministic threshold is 3 occurrences.`,
        severity: group.some((g) => g.severity === 'critical') ? 'critical' : 'high',
        contributingIncidentIds: group.map((g) => g.id),
        contributingActionIds: group.map((g) => g.linkedActionId).filter(Boolean) as string[],
        contributingReadingIds: [],
        recommendedAction: `Suspend non-essential contractor activity in ${zone?.name || 'affected zone'}, conduct mandatory toolbox briefing, and verify supervisor sign-off before next shift.`,
      });
    }
  });

  // Rule 2: Repeated unresolved violations (2+ open/assigned/in-progress in same zone)
  const unresolvedByZone = new Map<string, typeof state.incidents>();
  for (const inc of state.incidents) {
    if (inc.isDraft) continue;
    if (
      inc.status === 'Open' ||
      inc.status === 'Assigned' ||
      inc.status === 'In Progress' ||
      inc.status === 'Submitted for Approval'
    ) {
      const k = `${inc.mineId}::${inc.zoneId}`;
      const list = unresolvedByZone.get(k) || [];
      list.push(inc);
      unresolvedByZone.set(k, list);
    }
  }
  unresolvedByZone.forEach((group, key) => {
    if (group.length >= 2) {
      const [mineId, zoneId] = key.split('::');
      const zone = state.zones.find((z) => z.id === zoneId);
      pushAlert('UNRESOLVED_REPEAT', mineId, zoneId, {
        ruleLabel: 'Rule 02 · Repeated Unresolved',
        title: `${group.length} unresolved hazards in ${zone?.name || zoneId}`,
        explanation: `Multiple safety findings remain active without approved closure inside ${zone?.name || zoneId}. Accumulating open hazards indicates containment lag.`,
        severity: group.some((g) => g.severity === 'critical' || g.severity === 'high') ? 'high' : 'medium',
        contributingIncidentIds: group.map((g) => g.id),
        contributingActionIds: group.map((g) => g.linkedActionId).filter(Boolean) as string[],
        contributingReadingIds: [],
        recommendedAction:
          'Assign dedicated site engineer, enforce shift handover sign-off, and prioritize closure within 48 hours.',
      });
    }
  });

  // Rule 3: Multiple overdue corrective actions at same mine (2+)
  const overdueByMine = new Map<string, typeof state.correctiveActions>();
  for (const act of state.correctiveActions) {
    if (act.status !== 'Resolved' && (act.overdue || new Date(act.dueDate).getTime() < nowMs)) {
      const list = overdueByMine.get(act.mineId) || [];
      list.push(act);
      overdueByMine.set(act.mineId, list);
    }
  }
  overdueByMine.forEach((group, mineId) => {
    if (group.length >= 2) {
      const mine = state.mines.find((m) => m.id === mineId);
      pushAlert('OVERDUE_CLUSTER', mineId, undefined, {
        ruleLabel: 'Rule 03 · Overdue CAPA Cluster',
        title: `${group.length} overdue corrective actions at ${mine?.name || mineId}`,
        explanation: `Rule engine flagged ${group.length} past-due corrective actions across ${mine?.name || mineId}. Escalated overdue clusters carry heightened statutory audit exposure.`,
        severity: 'critical',
        contributingIncidentIds: group.map((a) => a.incidentId).filter(Boolean) as string[],
        contributingActionIds: group.map((a) => a.id),
        contributingReadingIds: [],
        recommendedAction:
          'Convene mine manager escalation review, reallocate resources, and notify corporate safety head.',
      });
    }
  });

  // Rule 4: Abnormal simulated environmental readings (latest breach per mine/zone)
  const latestBreachByZone = new Map<string, { reading: EnvironmentalReading; reasons: string[] }>();
  const sortedReadings = [...state.environmentalReadings].sort(
    (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime(),
  );
  const checked = new Set<string>();
  for (const r of sortedReadings) {
    if (checked.has(r.zoneId)) continue;
    checked.add(r.zoneId);
    const check = isEnvBreach(r);
    if (check.status === 'Breach') {
      const k = `${r.mineId}::${r.zoneId}`;
      if (!latestBreachByZone.has(k)) {
        latestBreachByZone.set(k, { reading: r, reasons: check.reasons });
      }
    }
  }
  latestBreachByZone.forEach(({ reading, reasons }, key) => {
    const [mineId, zoneId] = key.split('::');
    const zone = state.zones.find((z) => z.id === zoneId);
    pushAlert('ENV_THRESHOLD_BREACH', mineId, zoneId, {
      ruleLabel: 'Rule 04 · Env Telemetry Breach',
      title: `Environmental threshold breach at ${zone?.name || zoneId}`,
      explanation: `${reasons.join('; ')}. Threshold evaluation uses illustrative demo limits.`,
      severity: reading.pm25 > 85 || reading.waterPh < 5.5 || reading.waterPh > 9.2 ? 'critical' : 'high',
      contributingIncidentIds: [],
      contributingActionIds: [],
      contributingReadingIds: [reading.id],
      recommendedAction:
        'Activate dust mist cannons / effluent neutralization unit and log confirmatory sample within 2 hours.',
    });
  });

  return alerts.sort((a, b) => {
    const order = { critical: 0, high: 1, medium: 2, low: 3 };
    return order[a.severity] - order[b.severity];
  });
}
