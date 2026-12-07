import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { checklist } from '@firecheck/shared';
import { Card, Empty, Field, PendingTag, Tag } from '../components/ui';
import { db, type Defect } from '../db/local';
import { useScope } from '../hooks/useScope';
import { queue, today } from '../sync/queue';

export function Defects() {
  const defects = useLiveQuery(() => db.defects.where('status').equals('OPEN').toArray(), [], []);
  const assets = useLiveQuery(() => db.assets.toArray(), [], []);
  const sorted = [...defects].sort((a, b) => Number(b.critical) - Number(a.critical) || a.raisedOn.localeCompare(b.raisedOn));
  return (
    <Card title={`Open defects (${defects.length})`}>
      {sorted.length === 0 ? <Empty>No open defects.</Empty> : (
        <ul className="list">{sorted.map((d) => <Row key={d.id} d={d} question={(() => { const a = assets.find((x) => x.id === d.asset); return a ? checklist(a.type).find((i) => i.key === d.item)?.question ?? d.item : d.item; })()} />)}</ul>
      )}
    </Card>
  );
}

function Row({ d, question }: { d: Defect; question: string }) {
  const { hasRole } = useScope();
  const [replace, setReplace] = useState(false);
  const [made, setMade] = useState(today());
  return (
    <li style={{ display: 'block' }}>
      <div className="spread"><strong>{d.asset} <PendingTag pending={d._pending} /></strong>{d.critical ? <Tag tone="danger">out of service</Tag> : <Tag tone="warn">minor</Tag>}</div>
      <p>Failed: {question} <span className="muted">since {d.raisedOn}</span></p>
      {hasRole('TECHNICIAN') && (
        <div className="row">
          <button className="small primary" onClick={() => void queue('defect', 'resolve', { defectId: d.id, action: 'REPAIRED' })}>Repaired</button>
          <button className="small" onClick={() => setReplace(!replace)}>Replaced…</button>
          {replace && <><Field label="New unit made"><input type="date" max={today()} value={made} onChange={(e) => setMade(e.target.value)} /></Field><button className="small primary" onClick={() => void queue('defect', 'resolve', { defectId: d.id, action: 'REPLACED', newManufactured: made })}>Confirm replacement</button></>}
        </div>
      )}
    </li>
  );
}
