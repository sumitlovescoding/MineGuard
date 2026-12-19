import { zonesWithRisk } from '../services/metrics';
import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Activity, ArrowUpRight, CalendarClock, ChevronRight, Clock, MapPin, Plus, Wind } from 'lucide-react';
import {
  Area,
  AreaChart,
  Bar,
  BarChart,
  CartesianGrid,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import {
  SectionEyebrow,
  SeverityPill,
  StatusTag,
  btnAccent,
  btnSecondary,
} from '../components/EditorialPrimitives';
import { GisMap } from '../components/GisMap';
import { useApp } from '../context/AppContext';
import { useUi } from '../context/UiContext';
import { cn, formatDateTime, formatRelative, formatShortDate } from '../utils/format';

export function CorporateCommandPage({ onOpenReportModal }: { onOpenReportModal: () => void }) {
  const { state, cloud, metrics, runRiskAnalysis, advanceTimeHours } = useApp();
  const { notify } = useUi();
  const navigate = useNavigate();
  const [selectedMineId, setSelectedMineId] = useState<string | undefined>(undefined);

  const complianceTrend = state.history
    .slice(-12)
    .map((p) => ({ month: formatDateTime(p.at).slice(0, 6), rate: p.compliance }));

  const mineRankings = useMemo(() => {
    return [...state.mines]
      .map((m) => {
        const activeInc = state.incidents.filter(
          (i) => !i.isDraft && i.mineId === m.id && i.status !== 'Closed' && i.status !== 'Resolved',
        ).length;
        const overdue = state.correctiveActions.filter(
          (a) => a.mineId === m.id && a.status !== 'Resolved' && a.overdue,
        ).length;
        const adjusted = Math.max(40, Math.min(100, m.safetyRating - overdue * 4 - activeInc * 1));
        return { ...m, activeInc, overdue, adjusted };
      })
      .sort((a, b) => b.adjusted - a.adjusted);
  }, [state.mines, state.incidents, state.correctiveActions]);

  const latestEnv = useMemo(() => {
    const sorted = [...state.environmentalReadings].sort(
      (a, b) => new Date(b.recordedAt).getTime() - new Date(a.recordedAt).getTime(),
    );
    return sorted.filter((r, i) => sorted.findIndex((x) => x.mineId === r.mineId) === i);
  }, [state.environmentalReadings]);

  const upcomingDeadlines = useMemo(() => {
    return [...state.complianceRecords]
      .filter((c) => c.dueDate >= state.currentTimeIso)
      .sort((a, b) => new Date(a.dueDate).getTime() - new Date(b.dueDate).getTime())
      .slice(0, 5);
  }, [state.complianceRecords, state.currentTimeIso]);

  const recentIncidents = useMemo(
    () =>
      [...state.incidents]
        .filter((i) => !i.isDraft)
        .sort((a, b) => new Date(b.reportedAt).getTime() - new Date(a.reportedAt).getTime())
        .slice(0, 6),
    [state.incidents],
  );

  return (
    <div className="space-y-5">
      {/* Panoramic cinematic masthead */}
      <motion.section
        initial={{ opacity: 0, y: 12 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ duration: 0.4 }}
        className="relative overflow-hidden bg-carbon text-paper border border-carbon/20"
      >
        <div className="grid grid-cols-1 lg:grid-cols-12">
          <div className="relative lg:col-span-7 min-h-[260px] lg:min-h-[245px] overflow-hidden">
            <img
              src="/images/hero-mine.jpg"
              alt="Panoramic open-cast coal mine complex"
              className="absolute inset-0 w-full h-full object-cover object-center"
            />
            <div
              className="absolute inset-0"
              style={{
                background:
                  'linear-gradient(90deg, rgba(18,19,17,0.82) 0%, rgba(18,19,17,0.32) 55%, rgba(18,19,17,0.12) 100%)',
              }}
            />
            <div className="relative z-10 h-full flex flex-col justify-between p-5 sm:p-6">
              <div className="flex flex-wrap items-center gap-3 font-mono text-[10px] uppercase tracking-[0.18em] text-limestone-200">
                <span className="px-2 py-0.5 bg-ember text-paper font-semibold">
                  {cloud ? 'CLOUD DEMO' : 'LOCAL DEMO'}
                </span>
                <span>Network overview</span>
                <span className="opacity-60">|</span>
                <span className="tabular-nums">{formatDateTime(state.currentTimeIso)}</span>
              </div>
              <div className="mt-8">
                <h1 className="font-display text-5xl sm:text-6xl font-bold uppercase tracking-[-0.02em] leading-[0.88]">
                  Corporate
                  <br />
                  Command Centre
                </h1>
                <p className="text-sm text-limestone-200/90 mt-3 max-w-lg leading-relaxed">
                  {state.mines.length} collieries · {state.subsidiaries.length} subsidiaries ·{' '}
                  {state.mines.reduce((acc, m) => acc + m.activeWorkers, 0).toLocaleString()} personnel
                </p>
              </div>
            </div>
          </div>

          {/* Oversized Hero Compliance Readout */}
          <div className="lg:col-span-5 bg-carbon p-5 sm:p-6 flex flex-col justify-between border-t lg:border-t-0 lg:border-l border-white/10">
            <div>
              <div className="font-mono text-[10px] uppercase tracking-[0.2em] text-limestone-400">
                01 / Statutory Compliance Index
              </div>
              <div className="flex flex-wrap items-baseline gap-3 mt-2">
                <span className="font-display text-7xl sm:text-8xl font-bold tracking-[-0.03em] leading-none text-paper tabular-nums">
                  {metrics.complianceRate}
                  <span className="text-ember text-5xl">%</span>
                </span>
                <span className="font-mono text-[10px] uppercase tracking-wider text-[#8BB695]">
                  {state.complianceRecords.filter((c) => c.status === 'Compliant').length} of{' '}
                  {state.complianceRecords.length} verified
                </span>
              </div>
              <div className="h-2 bg-white/10 mt-4 overflow-hidden">
                <div
                  className="h-full bg-ember transition-all duration-500"
                  style={{ width: `${metrics.complianceRate}%` }}
                />
              </div>
            </div>

            <div className="grid grid-cols-2 gap-3 mt-6 pt-5 border-t border-white/10">
              <button
                onClick={() => navigate('/compliance')}
                className={cn(btnAccent, 'w-full justify-center py-2.5')}
              >
                <ChevronRight className="w-3.5 h-3.5" /> Registry
              </button>
              <button
                onClick={() => {
                  const res = runRiskAnalysis();
                  notify(
                    'Risk Engine Executed',
                    `${res.totalAlerts} active rule alert(s) verified (${res.newAlerts} new).`,
                    res.newAlerts > 0 ? 'warning' : 'success',
                  );
                }}
                className="inline-flex items-center justify-center gap-2 border border-white/25 text-paper px-3 py-2.5 text-xs font-semibold uppercase tracking-[0.12em] hover:bg-white/10 transition-colors"
              >
                <Activity className="w-3.5 h-3.5 text-[#8BB695]" /> Run Risk Scan
              </button>
            </div>
          </div>
        </div>
      </motion.section>

      {/* Asymmetric Oversized Editorial Metrics Strip (no repetitive card boxes) */}
      <section className="grid grid-cols-2 lg:grid-cols-4 border-y border-carbon/15 divide-y lg:divide-y-0 lg:divide-x divide-carbon/15 bg-paper">
        <button
          onClick={() => navigate('/incidents')}
          className="text-left p-4 sm:px-5 hover:bg-limestone-50 transition-colors group"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-limestone-600">
            <span>Active Incidents</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100 group-hover:text-ember" />
          </div>
          <div className="font-display text-5xl sm:text-6xl font-bold tabular-nums text-carbon mt-2 leading-none">
            {String(metrics.activeIncidents).padStart(2, '0')}
          </div>
          <div className="font-mono text-[10px] text-critical mt-2 uppercase tracking-wider">
            {metrics.criticalIncidents} Critical Severity
          </div>
        </button>

        <button
          onClick={() => navigate('/gis')}
          className="text-left p-4 sm:px-5 hover:bg-limestone-50 transition-colors group border-l border-carbon/15 lg:border-l-0"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-limestone-600">
            <span>Critical Risk Zones</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100 group-hover:text-ember" />
          </div>
          <div className="font-display text-5xl sm:text-6xl font-bold tabular-nums text-ember mt-2 leading-none">
            {String(metrics.criticalRiskZones).padStart(2, '0')}
          </div>
          <div className="font-mono text-[10px] text-limestone-600 mt-2 uppercase tracking-wider">
            Across {state.zones.length} Zones
          </div>
        </button>

        <button
          onClick={() => navigate('/actions')}
          className="text-left p-4 sm:px-5 hover:bg-limestone-50 transition-colors group"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-limestone-600">
            <span>Overdue Actions</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100 group-hover:text-ember" />
          </div>
          <div className="font-display text-5xl sm:text-6xl font-bold tabular-nums text-critical mt-2 leading-none">
            {String(metrics.overdueActions).padStart(2, '0')}
          </div>
          <div className="font-mono text-[10px] text-limestone-600 mt-2 uppercase tracking-wider">
            Auto-Escalation Active
          </div>
        </button>

        <button
          onClick={() => navigate('/approvals')}
          className="text-left p-4 sm:px-5 hover:bg-limestone-50 transition-colors group border-l border-carbon/15 lg:border-l-0"
        >
          <div className="flex items-center justify-between font-mono text-[10px] uppercase tracking-[0.16em] text-limestone-600">
            <span>Pending Approvals</span>
            <ArrowUpRight className="w-3.5 h-3.5 opacity-40 group-hover:opacity-100 group-hover:text-ember" />
          </div>
          <div className="font-display text-5xl sm:text-6xl font-bold tabular-nums text-carbon mt-2 leading-none">
            {String(metrics.pendingApprovals).padStart(2, '0')}
          </div>
          <div className="font-mono text-[10px] text-forest-dark mt-2 uppercase tracking-wider">
            Awaiting Sign-Off
          </div>
        </button>
      </section>

      {/* Flagship Asymmetric Grid: Large Interactive GIS Map + Risk Intelligence Dispatch */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6 items-start">
        <div className="xl:col-span-8 bg-paper border border-carbon/15">
          <div className="px-5 py-4 hairline-b flex flex-wrap items-center justify-between gap-3">
            <div>
              <SectionEyebrow index="02">Geospatial Operations</SectionEyebrow>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-carbon leading-none mt-1">
                Multi-Site Risk Map
              </h2>
            </div>
            <div className="flex flex-wrap items-center gap-1.5">
              <button
                onClick={() => setSelectedMineId(undefined)}
                className={cn(
                  'px-2.5 py-1 font-mono text-[10px] uppercase border transition-colors',
                  !selectedMineId
                    ? 'bg-carbon text-paper border-carbon'
                    : 'bg-limestone-50 border-carbon/15 hover:bg-limestone-200',
                )}
              >
                All Sites
              </button>
              {state.mines.map((m) => (
                <button
                  key={m.id}
                  onClick={() => setSelectedMineId(m.id)}
                  className={cn(
                    'px-2.5 py-1 font-mono text-[10px] uppercase border transition-colors',
                    selectedMineId === m.id
                      ? 'bg-ember text-paper border-ember'
                      : 'bg-limestone-50 border-carbon/15 hover:bg-limestone-200',
                  )}
                >
                  {m.code}
                </button>
              ))}
            </div>
          </div>
          <GisMap
            mines={state.mines}
            zones={zonesWithRisk(state)}
            incidents={state.incidents}
            selectedMineId={selectedMineId}
            heightClass="h-[440px]"
            onSelectMine={(id) => navigate(`/mines?focus=${id}`)}
            onSelectIncident={(id) => navigate(`/incidents?focus=${id}`)}
          />
          <div className="px-5 py-3 bg-limestone-50 hairline-t flex flex-wrap items-center justify-between gap-2 font-mono text-[10px] text-limestone-600 uppercase tracking-wider">
            <span>Click any colliery or hazard pin to inspect live telemetry</span>
            <button
              onClick={() => navigate('/gis')}
              className="text-ember hover:underline inline-flex items-center gap-1"
            >
              Open Full GIS Console <ChevronRight className="w-3 h-3" />
            </button>
          </div>
        </div>

        {/* Right: Rule-Based Risk Intelligence Feed */}
        <div className="xl:col-span-4 bg-paper border border-carbon/15 flex flex-col">
          <div className="px-5 py-4 hairline-b flex items-center justify-between">
            <div>
              <SectionEyebrow index="03">Rule-Based Prototype</SectionEyebrow>
              <h2 className="font-display text-2xl font-bold uppercase text-carbon leading-none mt-1">
                Risk Intelligence
              </h2>
            </div>
            <span className="font-mono text-[10px] px-2 py-0.5 bg-ember/15 text-ember border border-ember/30 font-semibold">
              {state.riskAlerts.length}
            </span>
          </div>

          <div className="divide-y divide-carbon/10 max-h-[410px] overflow-y-auto">
            {state.riskAlerts.length === 0 ? (
              <div className="p-6 text-sm text-limestone-600">No active deterministic rule alerts.</div>
            ) : (
              state.riskAlerts.map((alert) => {
                const mine = state.mines.find((m) => m.id === alert.mineId);
                return (
                  <button
                    key={alert.id}
                    onClick={() => navigate('/risk')}
                    className="w-full text-left p-4 hover:bg-limestone-50 transition-colors block"
                  >
                    <div className="flex items-center justify-between gap-2 mb-1.5">
                      <SeverityPill severity={alert.severity} />
                      <span className="font-mono text-[9px] uppercase tracking-wider text-limestone-500">
                        {alert.ruleLabel}
                      </span>
                    </div>
                    <div className="text-sm font-bold text-carbon leading-snug">{alert.title}</div>
                    <p className="text-xs text-carbon/70 mt-1 line-clamp-2 leading-relaxed">
                      {alert.explanation}
                    </p>
                    <div className="mt-2 flex items-center justify-between font-mono text-[10px] text-limestone-600">
                      <span>{mine?.code || alert.mineId}</span>
                      <span className="text-ember uppercase">Inspect →</span>
                    </div>
                  </button>
                );
              })
            )}
          </div>

          <div className="p-3.5 bg-limestone-50 hairline-t flex items-center justify-between gap-2">
            <button
              onClick={() => {
                const res = advanceTimeHours(48);
                notify(
                  'Demo Time +48h',
                  res.newlyOverdue > 0
                    ? `${res.newlyOverdue} overdue action(s) escalated.`
                    : 'Clock advanced cleanly.',
                  res.newlyOverdue > 0 ? 'warning' : 'info',
                );
              }}
              className="text-[10px] font-mono uppercase tracking-wider text-carbon hover:text-ember flex items-center gap-1.5"
            >
              <Clock className="w-3.5 h-3.5" /> Test +48h Escalation
            </button>
            <button
              onClick={() => navigate('/risk')}
              className="text-[10px] font-mono uppercase tracking-wider text-ember hover:underline"
            >
              All Alerts
            </button>
          </div>
        </div>
      </section>

      {/* Trends + Mine Rankings */}
      <section className="grid grid-cols-1 lg:grid-cols-12 gap-6">
        <div className="lg:col-span-7 bg-paper border border-carbon/15 p-5 sm:p-6">
          <div className="flex flex-wrap items-end justify-between gap-2 mb-5">
            <div>
              <SectionEyebrow index="04">Trajectory</SectionEyebrow>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-carbon leading-none mt-1">
                Statutory Compliance Trend
              </h2>
            </div>
            <span className="font-mono text-[10px] uppercase tracking-wider text-limestone-600">
              Recent snapshots · %
            </span>
          </div>
          <div className="h-[250px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <AreaChart data={complianceTrend} margin={{ top: 8, right: 12, left: -18, bottom: 0 }}>
                <defs>
                  <linearGradient id="compFill" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="#E65C28" stopOpacity={0.28} />
                    <stop offset="95%" stopColor="#E65C28" stopOpacity={0.02} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(32,34,31,0.1)" vertical={false} />
                <XAxis
                  dataKey="month"
                  tick={{ fill: '#635E53', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  domain={[40, 100]}
                  tick={{ fill: '#635E53', fontSize: 11, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#20221F',
                    border: 'none',
                    color: '#FAF9F6',
                    fontFamily: 'IBM Plex Mono',
                    fontSize: '11px',
                  }}
                />
                <Area
                  type="monotone"
                  dataKey="rate"
                  stroke="#E65C28"
                  strokeWidth={2.5}
                  fill="url(#compFill)"
                />
              </AreaChart>
            </ResponsiveContainer>
          </div>
        </div>

        <div className="lg:col-span-5 bg-paper border border-carbon/15 p-5 sm:p-6">
          <div className="flex items-end justify-between mb-4">
            <div>
              <SectionEyebrow index="05">Benchmarking</SectionEyebrow>
              <h2 className="font-display text-2xl sm:text-3xl font-bold uppercase text-carbon leading-none mt-1">
                Mine Safety Rankings
              </h2>
            </div>
            <button
              onClick={() => navigate('/mines')}
              className="font-mono text-[10px] uppercase text-ember hover:underline"
            >
              Network →
            </button>
          </div>
          <div className="divide-y divide-carbon/10">
            {mineRankings.map((m, idx) => (
              <div key={m.id} className="py-3 flex items-center gap-3">
                <span className="font-display text-2xl font-bold text-limestone-400 w-6 tabular-nums">
                  {String(idx + 1).padStart(2, '0')}
                </span>
                <div className="flex-1 min-w-0">
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-sm font-bold text-carbon truncate">{m.name}</span>
                    <span className="font-mono text-xs font-semibold tabular-nums text-carbon">
                      {m.adjusted}
                    </span>
                  </div>
                  <div className="h-1.5 bg-limestone-200 mt-1.5 overflow-hidden">
                    <div
                      className={cn(
                        'h-full',
                        m.adjusted >= 88 ? 'bg-forest' : m.adjusted >= 76 ? 'bg-ember' : 'bg-critical',
                      )}
                      style={{ width: `${m.adjusted}%` }}
                    />
                  </div>
                  <div className="flex items-center justify-between font-mono text-[9px] text-limestone-600 mt-1 uppercase tracking-wider">
                    <span>
                      {m.code} · {m.state}
                    </span>
                    <span>
                      {m.activeInc} Open · {m.overdue} Overdue
                    </span>
                  </div>
                </div>
              </div>
            ))}
          </div>
        </div>
      </section>

      {/* Bottom Dispatch Row: Incident Feed + Env Telemetry + Statutory Deadlines */}
      <section className="grid grid-cols-1 xl:grid-cols-12 gap-6">
        {/* Recent Incident Dispatch */}
        <div className="xl:col-span-5 bg-paper border border-carbon/15">
          <div className="px-5 py-4 hairline-b flex items-center justify-between">
            <div>
              <SectionEyebrow index="06">Live Dispatch</SectionEyebrow>
              <h2 className="font-display text-2xl font-bold uppercase text-carbon leading-none mt-1">
                Recent Incidents
              </h2>
            </div>
            <button onClick={() => navigate('/incidents')} className={btnSecondary}>
              View All
            </button>
          </div>
          <div className="divide-y divide-carbon/10">
            {recentIncidents.map((inc) => {
              const mine = state.mines.find((m) => m.id === inc.mineId);
              return (
                <button
                  key={inc.id}
                  onClick={() => navigate(`/incidents?focus=${inc.id}`)}
                  className="w-full text-left px-5 py-3.5 hover:bg-limestone-50 transition-colors flex flex-col sm:flex-row xl:flex-col 2xl:flex-row items-start justify-between gap-3"
                >
                  <div className="min-w-0">
                    <div className="flex flex-wrap items-center gap-2 mb-1">
                      <span className="font-mono text-[10px] font-semibold text-ember">
                        {inc.referenceCode}
                      </span>
                      <SeverityPill severity={inc.severity} />
                      {inc.source === 'offline_sync' && (
                        <span className="font-mono text-[9px] px-1.5 py-0.5 bg-carbon text-paper uppercase">
                          Synced
                        </span>
                      )}
                    </div>
                    <div className="text-sm font-semibold text-carbon line-clamp-2">{inc.title}</div>
                    <div className="font-mono text-[10px] text-limestone-600 mt-0.5 flex items-center gap-2">
                      <MapPin className="w-3 h-3" /> {mine?.name} ·{' '}
                      {formatRelative(inc.reportedAt, state.currentTimeIso)}
                    </div>
                  </div>
                  <StatusTag status={inc.status} className="shrink-0" />
                </button>
              );
            })}
          </div>
        </div>

        {/* Environmental Telemetry Strip */}
        <div className="xl:col-span-4 bg-paper border border-carbon/15 p-5">
          <div className="flex items-start justify-between mb-4">
            <div>
              <SectionEyebrow index="07">Simulated Telemetry</SectionEyebrow>
              <h2 className="font-display text-2xl font-bold uppercase text-carbon leading-none mt-1">
                Air particulates
              </h2>
            </div>
            <Wind className="w-4 h-4 text-ember" />
          </div>
          <div className="h-[190px] w-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                data={latestEnv.map((r) => ({
                  label: state.mines.find((m) => m.id === r.mineId)?.code || r.mineId,
                  pm25: r.pm25,
                  pm10: r.pm10,
                }))}
                margin={{ top: 4, right: 4, left: -22, bottom: 0 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="rgba(32,34,31,0.1)" vertical={false} />
                <XAxis
                  dataKey="label"
                  tick={{ fill: '#635E53', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <YAxis
                  tick={{ fill: '#635E53', fontSize: 10, fontFamily: 'IBM Plex Mono' }}
                  axisLine={false}
                  tickLine={false}
                />
                <Tooltip
                  contentStyle={{
                    backgroundColor: '#20221F',
                    border: 'none',
                    color: '#FAF9F6',
                    fontSize: '11px',
                    fontFamily: 'IBM Plex Mono',
                  }}
                />
                <Bar dataKey="pm25" name="PM2.5" fill="#E65C28" radius={[1, 1, 0, 0]} />
                <Bar dataKey="pm10" name="PM10" fill="#20221F" radius={[1, 1, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
          <div className="mt-4 pt-3 hairline-t flex items-center justify-between">
            <span className="font-mono text-[10px] uppercase tracking-wider text-critical font-semibold">
              {metrics.envBreaches} active zone breaches
            </span>
            <button
              onClick={() => navigate('/environment')}
              className="font-mono text-[10px] uppercase text-ember hover:underline"
            >
              Open Telemetry →
            </button>
          </div>
        </div>

        {/* Upcoming Statutory Deadlines */}
        <div className="xl:col-span-3 bg-paper border border-carbon/15">
          <div className="px-5 py-4 hairline-b flex items-center justify-between">
            <div>
              <SectionEyebrow index="08">Filings</SectionEyebrow>
              <h2 className="font-display text-2xl font-bold uppercase text-carbon leading-none mt-1">
                Deadlines
              </h2>
            </div>
            <CalendarClock className="w-4 h-4 text-limestone-600" />
          </div>
          <div className="divide-y divide-carbon/10">
            {!upcomingDeadlines.length && <p className="p-4 info">No upcoming renewals</p>}
            {upcomingDeadlines.map((c) => (
              <button
                key={c.id}
                onClick={() => navigate('/compliance?focus=' + c.id)}
                className="w-full text-left px-5 py-3.5 hover:bg-limestone-50 transition-colors block"
              >
                <div className="flex items-center justify-between gap-2">
                  <span className="font-mono text-[9px] uppercase text-limestone-600">{c.referenceCode}</span>
                  <StatusTag status={c.status} />
                </div>
                <div className="text-xs font-bold text-carbon mt-1 leading-snug">{c.title}</div>
                <div className="font-mono text-[10px] text-limestone-500 mt-1">
                  Due {formatShortDate(c.dueDate)}
                </div>
              </button>
            ))}
          </div>
        </div>
      </section>
      <section className="grid grid-cols-1 lg:grid-cols-2 gap-5">
        {['Inspection activity', 'Workspace activity'].map((label, n) => (
          <div key={label} className="panel">
            <h2>{label}</h2>
            {(n
              ? state.auditLogs
                  .slice(0, 5)
                  .map((a) => [a.timestamp, a.action.replace(/_/g, ' '), a.actorName, '/audit'])
              : state.inspections
                  .slice(0, 5)
                  .map((r) => [
                    r.completedDate || r.scheduledDate,
                    r.type + ' · ' + r.status,
                    r.inspectorName,
                    '/inspections?focus=' + r.id,
                  ])
            ).map(([time, title, name, link], j) => (
              <button
                key={j}
                className="w-full text-left hairline-b py-3 info flex justify-between gap-3"
                onClick={() => navigate(link)}
              >
                <span>
                  <b>{title}</b>
                  <br />
                  {name}
                </span>
                <span className="caption">{formatDateTime(time)}</span>
              </button>
            ))}
          </div>
        ))}
      </section>
    </div>
  );
}
