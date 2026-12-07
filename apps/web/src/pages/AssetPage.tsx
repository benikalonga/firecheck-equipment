import { useLiveQuery } from 'dexie-react-hooks';
import { useState } from 'react';
import { useNavigate, useParams } from 'react-router-dom';
import { ASSET_TYPES, checklist, dueDates, evaluate } from '@firecheck/shared';
import { Card, Empty, Field } from '../components/ui';
import { db, statusOf } from '../db/local';
import { useScope } from '../hooks/useScope';
import { queue, today } from '../sync/queue';

export function AssetPage() {
  const { id = '' } = useParams();
  const nav = useNavigate();
  const { hasRole } = useScope();
  const a = useLiveQuery(() => db.assets.get(id), [id]);
  const history = useLiveQuery(() => db.checks.where('asset').equals(id).reverse().sortBy('checkedOn'), [id], []);
  const [answers, setAnswers] = useState<Record<string, boolean>>({});
  const [note, setNote] = useState('');
  const [svc, setSvc] = useState({ kind: 'ANNUAL' as 'ANNUAL' | 'PRESSURE_TEST', doneOn: today() });
  if (!a) return <Empty>Unknown tag {id}.</Empty>;
  const items = checklist(a.type);
  const e = evaluate(a.type, answers);
  const due = dueDates(a);
  const status = statusOf(a, today());

  const submit = async () => {
    const checkId = crypto.randomUUID();
    await queue('check', 'record', { id: checkId, asset: a.id, checkedOn: today(), answers, note: note || undefined }, { table: 'checks', row: { id: checkId, asset: a.id, checkedOn: today(), result: e.result, by: 'me' } });
    await db.assets.update(a.id, { lastCheck: today(), outOfService: a.outOfService || e.outOfService });
    nav('/');
  };

  return (
    <>
      <div className="page-head"><div><h1>{a.id}</h1><p>{ASSET_TYPES[a.type].label} {a.size} · {a.location}</p></div><span className={`pill ${status}`}>{status.replaceAll('_', ' ').toLowerCase()}</span></div>
      <Card title="Due dates">
        <table><tbody>
          <tr><td>Monthly check</td><td>{due.check}</td></tr>
          <tr><td>Annual service</td><td>{due.service}</td></tr>
          {due.test && <tr><td>Pressure test</td><td>{due.test}</td></tr>}
          <tr><td>End of life</td><td>{due.endOfLife}</td></tr>
        </tbody></table>
      </Card>
      {hasRole('INSPECTOR') && !a.retired && (
        <Card title="Monthly check">
          <div className="qa">
            {items.map((i) => (
              <div key={i.key} className="q">
                <span>{i.question}{answers[i.key] === false && i.critical && <small>critical: takes it out of service</small>}</span>
                <span className="yn">
                  <button type="button" className={answers[i.key] === true ? 'yes' : ''} onClick={() => setAnswers({ ...answers, [i.key]: true })}>Yes</button>
                  <button type="button" className={answers[i.key] === false ? 'no' : ''} onClick={() => setAnswers({ ...answers, [i.key]: false })}>No</button>
                </span>
              </div>
            ))}
          </div>
          <Field label="Note (optional)"><input value={note} onChange={(ev) => setNote(ev.target.value)} maxLength={200} /></Field>
          <button className="primary" disabled={!e.complete} onClick={() => void submit()}>{e.complete ? `Save: ${e.result}` : `${e.missing.length} question(s) left`}</button>
        </Card>
      )}
      {hasRole('TECHNICIAN') && !a.retired && (
        <Card title="Service">
          <form className="row" onSubmit={(ev) => { ev.preventDefault(); void queue('service', 'record', { asset: a.id, ...svc }); }}>
            <select value={svc.kind} onChange={(ev) => setSvc({ ...svc, kind: ev.target.value as typeof svc.kind })} style={{ width: 'auto' }}><option value="ANNUAL">Annual service</option>{ASSET_TYPES[a.type].testYears > 0 && <option value="PRESSURE_TEST">Pressure test</option>}</select>
            <input type="date" max={today()} value={svc.doneOn} onChange={(ev) => setSvc({ ...svc, doneOn: ev.target.value })} style={{ width: 'auto' }} />
            <button>Record</button>
          </form>
          <button className="ghost" onClick={() => { const reason = prompt('Retire because: END_OF_LIFE, REMOVED or DAMAGED_BEYOND_REPAIR', 'END_OF_LIFE'); if (reason) void queue('asset', 'retire', { asset: a.id, reason: reason.toUpperCase() }); }}>Retire asset</button>
        </Card>
      )}
      <Card title="History">
        {history.length === 0 ? <Empty>Never checked.</Empty> : <ul className="list">{history.slice(0, 12).map((h) => <li key={h.id}><span>{h.checkedOn}</span><span className={h.result === 'PASS' ? 'pill OK' : 'pill OUT_OF_SERVICE'}>{h.result}</span></li>)}</ul>}
      </Card>
    </>
  );
}
