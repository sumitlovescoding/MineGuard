import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  LineChart,
  Line,
  Tooltip,
  ResponsiveContainer,
  XAxis,
  YAxis,
  CartesianGrid,
  ReferenceLine,
} from 'recharts';
import { useUi } from '../context/UiContext';
import {
  useDesk,
  Head,
  Tag,
  Severity,
  Table,
  MineSelect,
  Pick,
  Empty,
  Field,
  Modal,
  primary,
  accent,
  secondary,
  field,
  stamp,
  short,
} from '../components/Desk';
import { GisMap } from '../components/GisMap';
import { score, rate, active, zonesWithRisk } from '../services/metrics';
import { isEnvBreach } from '../services/riskEngine';
export function Mines() {
  const { s, focus, select } = useDesk();
  const m = s.mines.find((x) => x.id === focus) || s.mines[0];
  return (
    <>
      <Head
        title="Mine network"
        sub="Five fictional sites across three subsidiaries. Choose a mine to inspect its operating zones."
      />
      <div className="grid lg:grid-cols-[30%_1fr] gap-5 items-start">
        <div className="border-t border-carbon">
          {s.mines.map((r) => (
            <button
              key={r.id}
              onClick={() => select(r.id)}
              className={
                'block w-full hairline-b p-4 text-left ' +
                (r === m ? 'bg-carbon text-paper border-l-4 border-ember' : 'hover:bg-paper')
              }
            >
              <span className="font-mono text-xs">
                {r.code} / {r.state}
              </span>
              <h2 className="text-2xl font-bold uppercase">{r.name}</h2>
              <p className="text-xs mt-2">
                {rate(s, r.id)}% verified ·{' '}
                {s.incidents.filter(active).filter((i) => i.mineId === r.id).length} active
              </p>
            </button>
          ))}
        </div>
        <section className="min-w-0">
          <div className="relative bg-carbon p-6 text-paper min-h-60 flex flex-col justify-end overflow-hidden">
            <img
              src={m.heroImage}
              alt=""
              className="absolute inset-0 w-full h-full object-cover opacity-50"
            />
            <div className="relative">
              <Tag status={m.status} />
              <h2 className="font-bold uppercase text-5xl mt-3">{m.name}</h2>
              <div className="font-mono text-xs mt-2">
                {m.lat}, {m.lng} · {m.type} · {m.annualCapacityMT} MT/year
              </div>
            </div>
          </div>
          <div className="panel space-y-3 info">
            <b>
              {s.subsidiaries.find((r) => r.id === m.subsidiaryId)?.name} · Next audit{' '}
              {short(m.nextStatutoryAuditDate)}
            </b>
            <p>{m.description}</p>
            <div className="buttons">
              <Link className={primary} to={'/gis?mine=' + m.id}>
                Map zones
              </Link>
              <Link className={secondary} to={'/incidents?mine=' + m.id}>
                Incidents
              </Link>
              <Link className={secondary} to={'/compliance?mine=' + m.id}>
                Registry
              </Link>
            </div>
          </div>
          <Table
            rows={zonesWithRisk(s).filter((z) => z.mineId === m.id)}
            cols={[
              ['Zone', (z) => z.name, (z) => z.name],
              ['Watch level', (z) => <Tag status={z.riskTier} />],
              ['On shift', (z) => z.activeShiftHeadcount],
              ['Risk / 100', (z) => score(s, m.id, z.id), (z) => score(s, m.id, z.id)],
            ]}
          />
        </section>
      </div>
    </>
  );
}
export function Geo() {
  const { s, mine, match, bar, test, site, zone } = useDesk(),
    nav = useNavigate();
  const [layers, toggle] = useState([true, true, true]),
    [level, set] = useState('');
  const rows = s.incidents
    .filter(active)
    .filter(match)
    .filter(
      (i) => test(i.title, i.category, i.referenceCode, zone(i.zoneId)) && (!level || level === i.severity),
    );
  return (
    <>
      <Head
        title="GIS risk map"
        section="Spatial intelligence"
        sub="Select a mine to zoom into its benches. Outlines show illustrative risk zones. Coordinates come from each report."
      />
      <div className="bar">
        {bar}
        <Pick
          label="All severities"
          value={level}
          onChange={set}
          items={['low', 'medium', 'high', 'critical']}
        />
      </div>
      <div className="flex flex-wrap gap-4 mb-4">
        {['Mine sites', 'Active incidents', 'Risk zones'].map((l, j) => (
          <label className="caption flex gap-2" key={l}>
            <input
              type="checkbox"
              checked={layers[j]}
              onChange={() => toggle(layers.map((b, n) => (n === j ? !b : b)))}
            />
            {l}
          </label>
        ))}
      </div>
      <GisMap
        heightClass="h-[54vh] min-h-[340px]"
        mines={s.mines.filter((m) => !mine || mine === m.id)}
        selectedMineId={mine}
        zones={zonesWithRisk(s).filter(match)}
        incidents={rows}
        showMines={layers[0]}
        showIncidents={layers[1]}
        showRiskZones={layers[2]}
        onSelectMine={(id) => nav('/mines?focus=' + id)}
        onSelectIncident={(id) => nav('/incidents?focus=' + id)}
      />
      <Table
        rows={rows}
        cols={[
          [
            'Finding',
            (i) => (
              <Link className="link" to={'/incidents?focus=' + i.id}>
                {i.title}
              </Link>
            ),
          ],
          ['Site', (i) => site(i.mineId), (i) => i.mineId],
          ['Zone', (i) => zone(i.zoneId)],
          [
            'Coordinates',
            (i) => (
              <span className="font-mono text-xs">
                {i.lat.toFixed(5)}, {i.lng.toFixed(5)}
              </span>
            ),
          ],
          ['Severity', (i) => <Severity severity={i.severity} />],
        ]}
      />
    </>
  );
}
function Trend({
  data,
  metric,
  limit,
}: {
  data: { at: string; value: number }[];
  metric: string;
  limit?: number;
}) {
  return (
    <ResponsiveContainer width="100%" height={205}>
      <LineChart data={data} margin={{ top: 15, right: 15 }}>
        <CartesianGrid vertical={false} stroke="#ddd9cf" />
        <XAxis dataKey="at" fontSize={10} tickFormatter={stamp} minTickGap={30} />
        <YAxis
          width={36}
          domain={[0, (v: number) => (limit ? Math.ceil(Math.max(v, limit) * 1.12) : 100)]}
          fontSize={11}
        />
        <Tooltip labelFormatter={stamp} />
        {limit && <ReferenceLine y={limit} stroke="#b93832" strokeDasharray="6 3" />}
        {metric === 'Water pH' && <ReferenceLine y={6.5} stroke="#b93832" strokeDasharray="6 3" />}
        <Line name={metric} dataKey="value" stroke="#e65c28" strokeWidth={3} />
      </LineChart>
    </ResponsiveContainer>
  );
}
export function Risk() {
  const { s, match, test, bar, site, zone, runRiskAnalysis, acknowledgeRiskAlert } = useDesk(),
    { notify } = useUi();
  const rows = s.riskAlerts.filter(match).filter((r) => test(r.title, r.ruleLabel, r.explanation));
  return (
    <>
      <Head
        title="Risk intelligence"
        section="Explainable rules / Prototype"
        sub="Four rules check recurring findings, unresolved hazards, missed deadlines and telemetry. No trained model is used."
      >
        <button
          className={accent}
          onClick={() => {
            const r = runRiskAnalysis();
            notify('Analysis complete', r.totalAlerts + ' active alerts across the network', 'success');
          }}
        >
          Run risk analysis
        </button>
      </Head>
      <div className="grid lg:grid-cols-[1fr_2fr] gap-5 mb-5">
        <div className="bg-carbon text-paper p-6">
          <div className="caption !text-limestone-300">Network risk / 100</div>
          <div className="font-display font-bold text-7xl text-ember">{score(s)}</div>
          <p className="text-xs mt-3">
            Active incidents and alerts contribute 1, 3, 5 or 9 points by severity. Each overdue task adds 6.
            The score is 100 × points / (points + 50).
          </p>
        </div>
        <div className="panel">
          <h2>Network trend</h2>
          <Trend metric="Risk" data={s.history.slice(-18).map((r) => ({ at: r.at, value: r.risk }))} />
        </div>
      </div>
      <div className="bar">{bar}</div>
      {!rows.length && <Empty />}
      <div className="space-y-3">
        {rows.map((r) => (
          <article
            key={r.id}
            className={
              'panel grid md:grid-cols-[2fr_1fr] gap-5 border-l-4 ' +
              (r.severity === 'critical' ? 'border-l-critical' : 'border-l-ember')
            }
          >
            <section className="space-y-3">
              <div className="buttons">
                <Severity severity={r.severity} />
                <span className="caption">
                  {r.ruleLabel} · {site(r.mineId)} / {zone(r.zoneId)}
                </span>
              </div>
              <h2>{r.title}</h2>
              <p className="info">{r.explanation}</p>
              <div className="buttons">
                {r.contributingIncidentIds.map((id) => (
                  <Link className="link" key={id} to={'/incidents?focus=' + id}>
                    {s.incidents.find((i) => i.id === id)?.referenceCode} ↗
                  </Link>
                ))}
                {r.contributingActionIds.map((id) => (
                  <Link className="link" key={id} to={'/actions?focus=' + id}>
                    {s.correctiveActions.find((a) => a.id === id)?.referenceCode} ↗
                  </Link>
                ))}
                {r.contributingReadingIds.map((id) => (
                  <Link key={id} className="link" to={'/environment?mine=' + r.mineId}>
                    View reading · {id}
                  </Link>
                ))}
              </div>
            </section>
            <div className="space-y-2">
              <span className="caption">Suggested response · demo</span>
              <p className="info">{r.recommendedAction}</p>
              {r.acknowledged ? (
                <Tag status={'Acknowledged · ' + r.acknowledgedBy} />
              ) : (
                <button className={secondary} onClick={() => acknowledgeRiskAlert(r.id)}>
                  Acknowledge
                </button>
              )}
            </div>
          </article>
        ))}
      </div>
    </>
  );
}
const channels = [
  ['pm25', 'PM2.5', 'µg/m³', 60],
  ['pm10', 'PM10', 'µg/m³', 100],
  ['waterPh', 'Water pH', '', 8.5],
  ['noiseDb', 'Noise', 'dB(A)', 75],
  ['temperatureC', 'Temperature', '°C', 42],
] as const;
export function Environment() {
  const { s, u, mine, change, zone, site, simulateEnvironmentalAnomaly, addEnvironmentalReading } = useDesk(),
    { notify } = useUi();
  const [open, toggle] = useState(false),
    [metric, set] = useState(0);
  const id = mine || s.mines[0].id;
  const list = s.environmentalReadings
    .filter((r) => r.mineId === id)
    .sort((a, b) => b.recordedAt.localeCompare(a.recordedAt));
  const [key, label, unit, limit] = channels[metric];
  const alerts = s.riskAlerts.filter((a) => a.mineId === id && a.ruleId === 'ENV_THRESHOLD_BREACH');
  return (
    <>
      <Head
        title="Environmental monitoring"
        sub="Simulated telemetry and illustrative thresholds. Select a metric for its site history."
      >
        {u.role !== 'regulator' && (
          <>
            <button
              className={secondary}
              onClick={() => {
                simulateEnvironmentalAnomaly(id);
                notify('Anomaly simulated', site(id) + ' · risk updated', 'warning');
              }}
            >
              Simulate anomaly
            </button>
            <button className={accent} onClick={() => toggle(true)}>
              Add reading
            </button>
          </>
        )}
      </Head>
      <div className="bar">
        <MineSelect value={id} onChange={(v) => change('mine', v)} />
        <span className="caption">
          Latest · {stamp(list[0].recordedAt)} / {zone(list[0].zoneId)}
        </span>
      </div>
      <div className="strip">
        {channels.map(([k, l, u, t], j) => (
          <button
            key={k}
            className={
              'flex-1 text-left min-w-24 border-b-2 pb-2 ' +
              (metric === j ? 'border-ember' : 'border-transparent')
            }
            onClick={() => set(j)}
          >
            <span className="caption">{l}</span>
            <strong className={list[0][k] > t || (j === 2 && list[0][k] < 6.5) ? 'text-orange-400' : ''}>
              {list[0][k]}
            </strong>
            <span className="text-xs">
              {j === 2 ? '6.5 – ' : '≤ '}
              {t} {u}
            </span>
          </button>
        ))}
      </div>
      <div className="grid xl:grid-cols-[2fr_1fr] gap-4 mb-5">
        <div className="panel">
          <h2>
            {label} · {unit || 'pH scale'}
          </h2>
          <Trend
            metric={label}
            data={[...list].reverse().map((r) => ({ at: r.recordedAt, value: r[key] }))}
            limit={limit}
          />
        </div>
        <div className="panel">
          <h2>Zone alerts / {alerts.length}</h2>
          {alerts.map((r) => (
            <div key={r.id} className="py-3 info hairline-b">
              <Link className="link" to={'/risk?mine=' + id}>
                {zone(r.zoneId)} ↗
              </Link>
              <p>{r.explanation}</p>
            </div>
          ))}
          {!alerts.length && <Empty>No active breaches</Empty>}
        </div>
      </div>
      <Table
        rows={list}
        cols={[
          ['Recorded', (r) => stamp(r.recordedAt), (r) => r.recordedAt],
          ['Zone', (r) => zone(r.zoneId)],
          ['PM2.5', (r) => r.pm25],
          ['PM10', (r) => r.pm10],
          ['pH', (r) => r.waterPh],
          ['Noise', (r) => r.noiseDb],
          ['°C', (r) => r.temperatureC],
          ['Status', (r) => <Tag status={isEnvBreach(r).status} />],
        ]}
      />
      {open && (
        <Modal open title="Add reading" eyebrow={site(id)} onClose={() => toggle(false)}>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              const v = (k: string) => field(e.currentTarget, k);
              const r = addEnvironmentalReading({
                recordedAt: s.currentTimeIso,
                source: 'manual',
                mineId: id,
                zoneId: v('zone'),
                pm25: +v('pm25'),
                pm10: +v('pm10'),
                waterPh: +v('waterPh'),
                noiseDb: +v('noiseDb'),
                temperatureC: +v('temperatureC'),
              });
              toggle(false);
              notify('Reading added', r.status, 'success');
            }}
          >
            <Field label="Sampling zone">
              <select name="zone">
                {s.zones
                  .filter((z) => z.mineId === id)
                  .map((z) => (
                    <option key={z.id} value={z.id}>
                      {z.name}
                    </option>
                  ))}
              </select>
            </Field>
            {channels.map(([k, l, u]) => (
              <Field key={k} label={l + ' ' + u}>
                <input
                  type="number"
                  required
                  step="any"
                  min={k === 'temperatureC' ? -100 : 0}
                  max={k === 'waterPh' ? 14 : undefined}
                  name={k}
                  defaultValue={list[0][k]}
                />
              </Field>
            ))}
            <button className={accent}>Save reading</button>
          </form>
        </Modal>
      )}
    </>
  );
}
