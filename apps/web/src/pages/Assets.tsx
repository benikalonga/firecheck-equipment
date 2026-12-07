import { useLiveQuery } from 'dexie-react-hooks';
import { useState, type FormEvent } from 'react';
import { Link } from 'react-router-dom';
import { ASSET_TYPES, type AssetType } from '@firecheck/shared';
import { Card, Empty, Field, PendingTag } from '../components/ui';
import { db, statusOf } from '../db/local';
import { useScope } from '../hooks/useScope';
import { queue, today } from '../sync/queue';

export function Assets() {
  const { code, hasRole } = useScope();
  const assets = useLiveQuery(() => db.assets.orderBy('location').toArray(), [], []);
  const [f, setF] = useState({ id: '', location: '', type: 'EXT_FOAM' as AssetType, size: '6L', manufactured: today() });
  const submit = async (e: FormEvent) => {
    e.preventDefault();
    const data = { ...f, site: code };
    await queue('asset', 'register', data, { table: 'assets', row: { ...data, lastCheck: null, lastService: null, lastTest: null, outOfService: false, retired: null } });
    setF({ ...f, id: '' });
  };
  return (
    <>
      <Card title={`Equipment (${assets.filter((a) => !a.retired).length})`}>
        {assets.length === 0 ? <Empty>No equipment registered.</Empty> : (
          <table>
            <thead><tr><th>Tag</th><th>Location</th><th>Type</th><th>Status</th></tr></thead>
            <tbody>{assets.map((a) => { const s = statusOf(a, today()); return (
              <tr key={a.id} style={{ opacity: a.retired ? 0.5 : 1 }}><td><Link to={`/asset/${a.id}`}>{a.id}</Link> <PendingTag pending={a._pending} /></td><td className="mono">{a.location}</td><td>{ASSET_TYPES[a.type].label}</td><td>{a.retired ? 'retired' : <span className={`pill ${s}`}>{s.replaceAll('_', ' ').toLowerCase()}</span>}</td></tr>
            ); })}</tbody>
          </table>
        )}
      </Card>
      {hasRole('TECHNICIAN') && (
        <Card title="Register equipment">
          <form className="form" onSubmit={submit}>
            <div className="form-row">
              <Field label="Tag"><input value={f.id} onChange={(e) => setF({ ...f, id: e.target.value.toUpperCase() })} placeholder="FX-0011" required /></Field>
              <Field label="Location code" hint="BUILDING/FLOOR/POINT"><input value={f.location} onChange={(e) => setF({ ...f, location: e.target.value.toUpperCase() })} placeholder="B1/F3/STAIR_N" required /></Field>
            </div>
            <div className="form-row">
              <Field label="Type"><select value={f.type} onChange={(e) => setF({ ...f, type: e.target.value as AssetType })}>{(Object.keys(ASSET_TYPES) as AssetType[]).map((t) => <option key={t} value={t}>{ASSET_TYPES[t].label}</option>)}</select></Field>
              <Field label="Size"><input value={f.size} onChange={(e) => setF({ ...f, size: e.target.value.toUpperCase() })} /></Field>
              <Field label="Manufactured"><input type="date" max={today()} value={f.manufactured} onChange={(e) => setF({ ...f, manufactured: e.target.value })} /></Field>
            </div>
            <button className="primary">Register</button>
          </form>
        </Card>
      )}
    </>
  );
}
