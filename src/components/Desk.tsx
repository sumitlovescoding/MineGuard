import { useState, type ReactNode } from 'react';
import { useSearchParams } from 'react-router-dom';
import { ArrowUpDown, Search, Inbox } from 'lucide-react';
import { useApp } from '../context/AppContext';
import {
  PageHeader,
  StatusTag,
  SeverityPill,
  Modal,
  btnAccent,
  btnPrimary,
  btnSecondary,
} from './EditorialPrimitives';
import { formatDateTime, formatShortDate } from '../utils/format';
export {
  StatusTag as Tag,
  SeverityPill as Severity,
  Modal,
  btnAccent as accent,
  btnPrimary as primary,
  btnSecondary as secondary,
  formatDateTime as stamp,
  formatShortDate as short,
};
export function Head({
  title,
  sub,
  children,
  section = 'Operations',
}: {
  title: string;
  sub?: string;
  children?: ReactNode;
  section?: string;
}) {
  return <PageHeader eyebrow={section} index="MG /" title={title} subtitle={sub} actions={children} />;
}
export function useDesk() {
  const app = useApp(),
    { state: s, currentUser } = app,
    u = currentUser!;
  const [params, set] = useSearchParams();
  const change = (key: string, value = '') => {
    const p = new URLSearchParams(params);
    if (value) p.set(key, value);
    else p.delete(key);
    set(p, { replace: true });
  };
  const focus = params.get('focus') || '';
  const mine = params.get('mine') ?? (u.role === 'mine_manager' ? u.assignedMineId || '' : '');
  const site = (id: string) => s.mines.find((m) => m.id === id)?.name ?? id;
  const zone = (id?: string) => s.zones.find((z) => z.id === id)?.name ?? 'Across site';
  const match = (r: { mineId?: string }) => !mine || mine === r.mineId;
  const [q, search] = useState('');
  const test = (...values: unknown[]) => values.join(' ').toLowerCase().includes(q.trim().toLowerCase());
  const bar = (
    <>
      <label className="search">
        <Search size={15} />
        <input
          aria-label="Search"
          placeholder="Search records"
          value={q}
          onChange={(e) => search(e.target.value)}
        />
      </label>
      <MineSelect
        all
        value={mine}
        onChange={(v) => {
          const p = new URLSearchParams(params);
          p.set('mine', v);
          p.delete('focus');
          set(p);
        }}
      />
    </>
  );
  return {
    ...app,
    s,
    u,
    params,
    change,
    focus,
    select: (id = '') => change('focus', id),
    mine,
    match,
    site,
    zone,
    test,
    bar,
    review: ['corporate_admin', 'regulator'].includes(u.role),
    assign: ['corporate_admin', 'mine_manager'].includes(u.role),
  };
}
export function MineSelect({
  all,
  value,
  onChange,
}: {
  all?: boolean;
  value: string;
  onChange: (v: string) => void;
}) {
  const { state } = useApp();
  return (
    <select aria-label="Mine site" value={value} onChange={(e) => onChange(e.target.value)}>
      {all && <option value="">All mines</option>}
      {state.mines.map((m) => (
        <option key={m.id} value={m.id}>
          {m.name}
        </option>
      ))}
    </select>
  );
}
export function Pick({
  items,
  label,
  value,
  onChange,
}: {
  items: readonly string[];
  label: string;
  value: string;
  onChange: (v: string) => void;
}) {
  return (
    <select aria-label={label} value={value} onChange={(e) => onChange(e.target.value)}>
      <option value="">{label}</option>
      {items.map((i) => (
        <option key={i}>{i}</option>
      ))}
    </select>
  );
}
export function Field({
  label,
  children,
  wide = false,
}: {
  label: string;
  children: ReactNode;
  wide?: boolean;
}) {
  return (
    <label className={wide ? 'col-span-full' : ''}>
      <span className="caption block mb-1">{label}</span>
      {children}
    </label>
  );
}
export function Empty({
  children = 'No matching records. Try another site or filter.',
}: {
  children?: ReactNode;
}) {
  return (
    <div className="flex items-center justify-center gap-3 p-8 bg-paper text-sm text-carbon-500">
      <Inbox size={19} />
      {children}
    </div>
  );
}
export function Table<T>({
  rows,
  cols,
}: {
  rows: T[];
  cols: [string, (r: T) => ReactNode, ((r: T) => string | number)?][];
}) {
  const [sort, set] = useState({ col: -1, dir: 1 });
  const key = cols[sort.col]?.[2];
  const list = key
    ? [...rows].sort(
        (a, b) => sort.dir * String(key(a)).localeCompare(String(key(b)), undefined, { numeric: true }),
      )
    : rows;
  return (
    <div className="sheet">
      <table>
        <thead>
          <tr>
            {cols.map(([name, , order], i) => (
              <th key={name}>
                {order ? (
                  <button onClick={() => set({ col: i, dir: sort.col === i ? -sort.dir : 1 })}>
                    {name} {i === sort.col ? sort.dir === 1 ? '↑' : '↓' : <ArrowUpDown size={11} />}
                  </button>
                ) : (
                  name
                )}
              </th>
            ))}
          </tr>
        </thead>
        <tbody>
          {list.map((r, i) => (
            <tr key={i}>
              {cols.map(([name, render]) => (
                <td key={name}>{render(r)}</td>
              ))}
            </tr>
          ))}
        </tbody>
      </table>
      {!rows.length && <Empty />}
    </div>
  );
}
export const dateVal = (iso: string) => new Date(iso).toLocaleDateString('sv-SE');
export const localTime = (iso: string) => dateVal(iso) + 'T' + new Date(iso).toTimeString().slice(0, 5);
export const field = (form: HTMLFormElement, key: string) => String(new FormData(form).get(key) ?? '').trim();
export function Photos({ items }: { items: { dataUrl: string; name: string }[] }) {
  const [full, set] = useState('');
  return (
    <div className="flex flex-wrap gap-2">
      {items.map((a, i) => (
        <button key={i} type="button" onClick={() => set(full === a.dataUrl ? '' : a.dataUrl)}>
          <img
            alt={a.name}
            src={a.dataUrl}
            className={full === a.dataUrl ? 'w-full' : 'h-24 w-32 object-cover'}
          />
        </button>
      ))}
    </div>
  );
}
