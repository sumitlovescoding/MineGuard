import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import {
  useDesk,
  Head,
  Table,
  Tag,
  Pick,
  Empty,
  primary,
  secondary,
  accent,
  short,
  stamp,
  dateVal,
  MineSelect,
} from '../components/Desk';
import { useUi } from '../context/UiContext';
import { ROLE_META, type UserRole } from '../types/models';
import { downloadCsvFile } from '../utils/format';
import { isEnvBreach } from '../services/riskEngine';
export function Reports() {
  const { s, mine, change, match, site, u } = useDesk(),
    [selected, set] = useState(0);
  const worker = (id: string) => s.workers.find((w) => w.id === id);
  const reports: [string, string[], (string | number)[][]][] = [
    [
      'Mine compliance',
      ['Ref', 'Mine', 'Document', 'Category', 'Officer', 'Due', 'Verification'],
      s.complianceRecords
        .filter(match)
        .map((r) => [
          r.referenceCode,
          site(r.mineId),
          r.title,
          r.category,
          r.responsibleOfficer,
          short(r.dueDate),
          r.status,
        ]),
    ],
    [
      'Safety incidents',
      ['Ref', 'Mine', 'Reported', 'Finding', 'Severity', 'Status', 'Officer'],
      s.incidents
        .filter(match)
        .filter((i) => !i.isDraft)
        .map((i) => [
          i.referenceCode,
          site(i.mineId),
          stamp(i.reportedAt),
          i.title,
          i.severity,
          i.status,
          i.reportedByName,
        ]),
    ],
    [
      'Corrective actions',
      ['Ref', 'Mine', 'Action', 'Owner', 'Due', 'Status', 'Overdue'],
      s.correctiveActions
        .filter(match)
        .map((a) => [
          a.referenceCode,
          site(a.mineId),
          a.title,
          a.assignedToName,
          stamp(a.dueDate),
          a.status,
          a.overdue ? 'Yes' : 'No',
        ]),
    ],
    [
      'Environmental',
      ['Mine', 'Time', 'PM2.5', 'PM10', 'pH', 'Noise', 'Temp °C', 'Status'],
      s.environmentalReadings
        .filter(match)
        .map((r) => [
          site(r.mineId),
          stamp(r.recordedAt),
          r.pm25,
          r.pm10,
          r.waterPh,
          r.noiseDb,
          r.temperatureC,
          isEnvBreach(r).status,
        ]),
    ],
    [
      'Contractor attendance',
      ['Mine', 'Date', 'Worker', 'Contractor', 'Shift', 'Status', 'PPE'],
      s.attendance
        .filter(match)
        .map((a) => [
          site(a.mineId),
          a.date,
          worker(a.workerId)?.name || a.workerId,
          s.contractors.find((c) => c.id === worker(a.workerId)?.contractorId)?.name || '—',
          a.shift,
          a.status,
          a.ppeCheckPassed ? 'Yes' : 'No',
        ]),
    ],
  ];
  const [title, headers, rows] = reports[selected];
  return (
    <>
      <div className="no-print">
        <Head title="Reporting centre" section="Governance / Exports">
          <button className={primary} onClick={() => downloadCsvFile(title + '.csv', headers, rows)}>
            Export CSV
          </button>
          <button className={accent} onClick={() => window.print()}>
            Print / Save PDF
          </button>
        </Head>
        <div className="bar">
          <MineSelect all value={mine} onChange={(id) => change('mine', id)} />
          <select aria-label="Report type" value={selected} onChange={(e) => set(+e.target.value)}>
            {reports.map(([t], i) => (
              <option key={t} value={i}>
                {t}
              </option>
            ))}
          </select>
        </div>
      </div>
      <div className="panel print-sheet">
        <div className="caption">Mineguard / Demonstration report · {dateVal(s.currentTimeIso)}</div>
        <h1 className="text-4xl font-bold uppercase my-3">{title} report</h1>
        <p className="info mb-5">
          {mine ? site(mine) : 'All sites'} · {rows.length} records · Prepared by {u.name} · Fictional data
          for demonstration only
        </p>
        <Table
          key={title}
          rows={rows}
          cols={headers.map((h, j) => [
            h,
            (row: (string | number)[]) => row[j],
            (row: (string | number)[]) => row[j],
          ])}
        />
      </div>
    </>
  );
}
export function Audit() {
  const { s, cloud, bar, test, match } = useDesk(),
    [kind, set] = useState('');
  const rows = s.auditLogs
    .filter(match)
    .filter(
      (a) =>
        (!kind || a.entityType === kind) &&
        test(a.action, a.actorName, a.entityId, a.entityRef, a.details, a.action.replace(/_/g, ' ')),
    );
  return (
    <>
      <Head
        title="Audit trail"
        section="Governance / Event ledger"
        sub={
          cloud
            ? 'Firestore history · server timestamps and account names for shared record changes.'
            : 'Local practice history for this browser.'
        }
      >
        <button
          className={primary}
          onClick={() =>
            downloadCsvFile(
              'audit.csv',
              ['Time', 'Actor', 'Role', 'Action', 'ID', 'Reference', 'Previous', 'New', 'Details'],
              rows.map((a) => [
                a.timestamp,
                a.actorName,
                a.actorRole,
                a.action,
                a.entityId,
                a.entityRef,
                a.previousStatus,
                a.newStatus,
                a.details,
              ]),
            )
          }
        >
          Export CSV
        </button>
      </Head>
      <div className="bar">
        {bar}
        <Pick
          label="All entities"
          value={kind}
          onChange={set}
          items={[...new Set(s.auditLogs.map((a) => a.entityType))]}
        />
      </div>
      <Table
        rows={rows}
        cols={[
          ['Timestamp', (a) => stamp(a.timestamp), (a) => a.timestamp],
          [
            'Actor',
            (a) => (
              <>
                {a.actorName}
                <div className="caption">
                  {a.actorId === 'system' ? 'System' : ROLE_META[a.actorRole].label}
                </div>
              </>
            ),
            (a) => a.actorName,
          ],
          [
            'Event',
            (a) => (
              <>
                <b className="caption">{a.action.replace(/_/g, ' ')}</b>
                <p>{a.details}</p>
              </>
            ),
          ],
          [
            'Entity',
            (a) => (
              <div className="font-mono text-xs">
                {a.entityRef}
                <br />
                {a.entityId}
              </div>
            ),
            (a) => a.entityId,
          ],
          [
            'Change',
            (a) => (
              <>
                {a.previousStatus || '—'} → {a.newStatus || '—'}
              </>
            ),
          ],
        ]}
      />
    </>
  );
}
export function Notifications() {
  const { s, u, cloud, markNotificationRead, markAllNotificationsRead } = useDesk(),
    [only, set] = useState(false);
  const list = s.notifications.filter((n) => n.targetRoles.includes(u.role) && (!only || !n.read));
  return (
    <>
      <Head
        title="Notifications"
        section="Dispatch / Inbox"
        sub={
          'For ' +
          ROLE_META[u.role].label +
          (cloud ? ' · Read status is saved on this device.' : ' · Read status is shared in this demo.')
        }
      >
        <button className={secondary} onClick={() => set(!only)}>
          {only ? 'Show all' : 'Unread only'}
        </button>
        <button className={primary} onClick={markAllNotificationsRead}>
          Mark all read
        </button>
      </Head>
      {!list.length && <Empty>Inbox clear</Empty>}
      {list.map((n) => {
        const path = {
          incident: '/incidents',
          action: '/actions',
          compliance: '/compliance',
          environment: '/environment',
          risk: '/risk',
          sync: u.role === 'safety_officer' ? '/safety' : '/settings',
        }[n.entityType || 'risk'];
        const target =
          path +
          (['incident', 'action', 'compliance'].includes(n.entityType || '') && n.entityId
            ? '?focus=' + n.entityId
            : n.mineId && n.entityType === 'environment'
              ? '?mine=' + n.mineId
              : '');
        return (
          <div
            key={n.id}
            className={
              'panel flex flex-wrap gap-3 justify-between items-center ' +
              (n.read ? '!bg-transparent' : '!border-l-4 !border-l-ember')
            }
          >
            <div className="flex-1 min-w-48">
              <span className="caption">
                {stamp(n.createdAt)} · {n.severity}
              </span>
              <Link to={target} className="link block my-1" onClick={() => markNotificationRead(n.id)}>
                {n.title} ↗
              </Link>
              <p className="info">{n.message}</p>
            </div>
            {!n.read && (
              <button className={secondary} onClick={() => markNotificationRead(n.id)}>
                Mark read
              </button>
            )}
          </div>
        );
      })}
    </>
  );
}
export function Settings() {
  const { s, u, cloud, linkStatus, switchRole, logout, setDemoOffline, isOnlineEffective, syncOfflineQueue } =
      useDesk(),
    nav = useNavigate(),
    { notify } = useUi();
  const [dense, set] = useState(localStorage.getItem('mg-compact') === 'yes');
  return (
    <>
      <Head
        title="Workspace settings"
        section={cloud ? 'System / Firebase' : 'System / Local demo'}
        sub={
          cloud
            ? 'Shared records sync through Firestore. Drafts and pending reports stay on this device.'
            : 'All records stay in this browser profile. Use the same tab when changing roles.'
        }
      />
      <div className="grid lg:grid-cols-2 gap-5">
        <div className="panel space-y-4">
          <h2>{u.name}</h2>
          <p className="info">
            {u.email} · {u.badgeNumber}
          </p>
          {cloud ? (
            <p className="info">
              {ROLE_META[u.role].label} · {linkStatus}
            </p>
          ) : (
            s.users.slice(0, 4).map((p) => (
              <button
                key={p.id}
                className="block hairline-b w-full text-left py-3 info"
                onClick={() => {
                  switchRole(p.role);
                  nav(ROLE_META[p.role].homePath);
                }}
              >
                <b>{ROLE_META[p.role].label}</b> / {p.name} ↗
              </button>
            ))
          )}
          <button className={secondary} onClick={logout}>
            Sign out
          </button>
        </div>
        <div className="panel space-y-4">
          <h2>{cloud ? 'Cloud workspace' : 'Local data'}</h2>
          <Tag status={isOnlineEffective ? 'Online' : 'Offline'} />
          <p className="info">
            {s.offlineQueue.length} queued · {s.auditLogs.length} events · Clock +{s.offsetHours} h
          </p>
          <div className="buttons">
            <button className={secondary} onClick={() => setDemoOffline(!s.demoOffline)}>
              {s.demoOffline ? 'End offline demo' : 'Simulate offline'}
            </button>
            <button
              className={primary}
              disabled={!isOnlineEffective || !s.offlineQueue.length}
              onClick={async () => {
                const res = await syncOfflineQueue();
                notify(
                  'Report sync',
                  res.synced + ' synced · ' + res.skipped + ' skipped',
                  res.skipped ? 'warning' : 'success',
                );
              }}
            >
              Sync reports
            </button>
          </div>
          <label className="info flex gap-2">
            <input
              type="checkbox"
              checked={dense}
              onChange={(e) => {
                set(e.target.checked);
                localStorage.setItem('mg-compact', e.target.checked ? 'yes' : 'no');
                document.body.classList.toggle('dense', e.target.checked);
              }}
            />
            Compact table rows
          </label>
          <p className="info">
            {cloud
              ? 'Your role is assigned in Firestore. Sign out to switch accounts. Use only example data on a trusted device.'
              : 'Use Demo Controls to simulate or reset the local workspace.'}
          </p>
        </div>
      </div>
    </>
  );
}
