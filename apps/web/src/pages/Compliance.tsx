import { useLiveQuery } from 'dexie-react-hooks';
import { compliance, type AssetStatus } from '@firecheck/shared';
import { Card, Empty, Meter, Stat } from '../components/ui';
import { db, statusOf } from '../db/local';
import { today } from '../sync/queue';

const ORDER: AssetStatus[] = ['OUT_OF_SERVICE', 'END_OF_LIFE', 'TEST_DUE', 'SERVICE_DUE', 'CHECK_DUE', 'OK'];

export function Compliance() {
  const assets = useLiveQuery(() => db.assets.toArray(), [], []);
  const active = assets.filter((a) => !a.retired);
  const now = today();
  const statuses = active.map((a) => statusOf(a, now));
  const pct = compliance(statuses);
  const floors = [...new Set(active.map((a) => a.location.split('/').slice(0, 2).join('/')))].sort();
  if (!active.length) return <Empty>No equipment yet.</Empty>;
  return (
    <>
      <div className="gauge" style={{ color: pct >= 95 ? 'var(--ok)' : pct >= 80 ? 'var(--warn)' : 'var(--danger)' }}>{pct} %</div>
      <p className="muted" style={{ textAlign: 'center' }}>equipment fully in order</p>
      <div className="stats">{ORDER.filter((s) => s !== 'OK').map((s) => <Stat key={s} label={s.replaceAll('_', ' ').toLowerCase()} value={statuses.filter((x) => x === s).length} tone={statuses.includes(s) ? (s === 'OUT_OF_SERVICE' || s === 'END_OF_LIFE' ? 'danger' : 'warn') : 'ok'} />)}</div>
      <Card title="By floor">
        <ul className="list">
          {floors.map((f) => {
            const list = active.filter((a) => a.location.startsWith(f)).map((a) => statusOf(a, now));
            const p = compliance(list);
            return <li key={f} style={{ display: 'block' }}><div className="spread"><span className="mono">{f}</span><span>{p} % · {list.length} item(s)</span></div><Meter value={p} max={100} tone={p >= 95 ? 'ok' : p >= 80 ? 'warn' : 'danger'} /></li>;
          })}
        </ul>
      </Card>
    </>
  );
}
