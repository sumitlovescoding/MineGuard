import type { AppState, Incident } from '../types/models';
export const active = (i: Incident) => !i.isDraft && !['Closed', 'Resolved'].includes(i.status);
export function rate(s: AppState, mine?: string) {
  const records = s.complianceRecords.filter((r) => !mine || r.mineId === mine);
  return Math.round(
    (100 * records.filter((r) => r.status === 'Compliant').length) / Math.max(records.length, 1),
  );
}
export function score(s: AppState, mine?: string, zone?: string) {
  const match = (r: { mineId: string; zoneId?: string }) =>
    (!mine || r.mineId === mine) && (!zone || r.zoneId === zone);
  const points = { low: 1, medium: 3, high: 5, critical: 9 };
  const total =
    s.incidents
      .filter(active)
      .filter(match)
      .reduce((n, i) => n + points[i.severity], 0) +
    s.correctiveActions.filter(match).filter((a) => a.overdue && a.status !== 'Resolved').length * 6 +
    s.riskAlerts.filter(match).reduce((n, a) => n + points[a.severity], 0);
  return Math.round((100 * total) / (total + (zone ? 12 : mine ? 20 : 50)));
}
export function zonesWithRisk(s: AppState) {
  return s.zones.map((z) => {
    const critical =
      s.incidents.some((i) => active(i) && i.zoneId === z.id && i.severity === 'critical') ||
      s.riskAlerts.some((a) => a.zoneId === z.id && a.severity === 'critical');
    return {
      ...z,
      riskTier: critical
        ? ('Critical' as const)
        : z.riskTier !== 'Critical' && score(s, z.mineId, z.id) >= 40
          ? ('Elevated' as const)
          : z.riskTier,
    };
  });
}
