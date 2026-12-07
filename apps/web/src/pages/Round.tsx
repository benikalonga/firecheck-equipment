import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { ASSET_TYPES } from '@firecheck/shared';
import { Card, Empty, Field } from '../components/ui';
import { db, statusOf } from '../db/local';
import { today } from '../sync/queue';

/** The monthly inspection round: everything not yet checked this month, in walking order (by location). */
export function Round() {
  const nav = useNavigate();
  const [tag, setTag] = useState('');
  const month = today().slice(0, 7);
  const assets = useLiveQuery(() => db.assets.orderBy('location').toArray(), [], []);
  const active = assets.filter((a) => !a.retired);
  const todo = active.filter((a) => !a.lastCheck || a.lastCheck.slice(0, 7) < month);
  const done = active.length - todo.length;
  return (
    <>
      <div className="gauge">{done}/{active.length}</div>
      <p className="muted" style={{ textAlign: 'center' }}>checked in {month}</p>
      <form className="row" onSubmit={(e) => { e.preventDefault(); if (assets.some((a) => a.id === tag)) nav(`/asset/${tag}`); }}>
        <Field label="Tag number"><input value={tag} onChange={(e) => setTag(e.target.value.toUpperCase())} placeholder="FX-0001" /></Field>
        <button className="primary">Open</button>
      </form>
      <Card title="Still to check">
        {todo.length === 0 ? <Empty>Round complete for {month}.</Empty> : (
          <div className="due">
            {todo.map((a) => (
              <Link key={a.id} to={`/asset/${a.id}`}>
                <span><strong>{a.id}</strong> · {ASSET_TYPES[a.type].label}<br /><span className="loc">{a.location}</span></span>
                <span className={`pill ${statusOf(a, today())}`}>{statusOf(a, today()).replaceAll('_', ' ').toLowerCase()}</span>
              </Link>
            ))}
          </div>
        )}
      </Card>
    </>
  );
}
