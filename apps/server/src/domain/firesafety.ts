import { checkSchema, evaluate, registerSchema, resolveSchema, retireSchema, serviceSchema, type AssetType } from '@firecheck/shared';
import { randomUUID } from 'node:crypto';
import type { Conn } from '../db/pool';
import { DomainError, NotFoundError, invariant } from '../errors';
import type { RequestContext } from '../http/context';
import type { Change, CommandRegistry } from '../sync/engine';

const today = () => new Date().toISOString().slice(0, 10);

function requireRole(ctx: RequestContext, role: string): void {
  if (!ctx.roles.includes(role)) throw new DomainError(`Requires role ${role}`, 'FORBIDDEN');
}

async function lockAsset(conn: Conn, code: string, ctx: RequestContext) {
  const [a] = await conn.query('SELECT * FROM assets WHERE code = ? FOR UPDATE', [code]);
  if (!a) throw new NotFoundError(`Asset ${code}`);
  if (!ctx.scopes.includes(a.site)) throw new DomainError(`Device is not scoped to ${a.site}`, 'FORBIDDEN');
  return a;
}

async function assetChange(conn: Conn, code: string): Promise<Change> {
  const [a] = await conn.query('SELECT * FROM assets WHERE code = ?', [code]);
  return {
    entity: 'asset', id: code, scope: a.site,
    data: { id: code, site: a.site, location: a.location, type: a.type, size: a.size, manufactured: a.manufactured, lastCheck: a.last_check, lastService: a.last_service, lastTest: a.last_test, outOfService: !!a.out_of_service, retired: a.retired },
  };
}

function defectChange(d: Record<string, unknown>, site: string): Change {
  return { entity: 'defect', id: String(d.id), scope: site, data: { id: d.id, asset: d.asset, item: d.item, critical: !!d.critical, status: d.status, raisedOn: d.raised_on, resolvedOn: d.resolved_on ?? null, action: d.action ?? null } };
}

export const fireCommands: CommandRegistry = {
  'asset.register': async (conn, raw, ctx) => {
    const d = registerSchema.parse(raw);
    requireRole(ctx, 'TECHNICIAN');
    invariant(ctx.scopes.includes(d.site), `Device is not scoped to ${d.site}`);
    invariant(d.manufactured <= today(), 'Manufacture date is in the future');
    const [dup] = await conn.query('SELECT code FROM assets WHERE code = ?', [d.id]);
    invariant(!dup, `Tag ${d.id} is already registered`);
    await conn.query('INSERT INTO assets (code, site, location, type, size, manufactured) VALUES (?, ?, ?, ?, ?, ?)', [d.id, d.site, d.location, d.type, d.size, d.manufactured]);
    return [await assetChange(conn, d.id)];
  },

  /** Monthly visual check: the full checklist must be answered; failures raise defects, critical ones take the asset out of service. */
  'check.record': async (conn, raw, ctx) => {
    const d = checkSchema.parse(raw);
    requireRole(ctx, 'INSPECTOR');
    const a = await lockAsset(conn, d.asset, ctx);
    invariant(!a.retired, 'Asset is retired');
    invariant(d.checkedOn <= today(), 'Check date is in the future');
    const e = evaluate(a.type as AssetType, d.answers);
    invariant(e.complete, `Unanswered: ${e.missing.join(', ')}`);
    await conn.query('INSERT INTO checks (id, asset, checked_on, result, answers, note, inspector) VALUES (?, ?, ?, ?, ?, ?, ?)', [d.id, d.asset, d.checkedOn, e.result, JSON.stringify(d.answers), d.note ?? null, ctx.actorId]);
    const changes: Change[] = [];
    for (const f of e.defects) {
      const [open] = await conn.query("SELECT id FROM defects WHERE asset = ? AND item = ? AND status = 'OPEN'", [d.asset, f.item]);
      if (open) continue;
      const row = { id: randomUUID(), asset: d.asset, item: f.item, critical: f.critical ? 1 : 0, status: 'OPEN', raised_on: d.checkedOn };
      await conn.query('INSERT INTO defects (id, asset, check_id, item, critical, raised_on) VALUES (?, ?, ?, ?, ?, ?)', [row.id, d.asset, d.id, f.item, row.critical, d.checkedOn]);
      changes.push(defectChange(row, a.site));
    }
    await conn.query('UPDATE assets SET last_check = GREATEST(COALESCE(last_check, ?), ?), out_of_service = out_of_service OR ? WHERE code = ?', [d.checkedOn, d.checkedOn, e.outOfService ? 1 : 0, d.asset]);
    changes.push(await assetChange(conn, d.asset), { entity: 'check', id: d.id, scope: a.site, data: { id: d.id, asset: d.asset, checkedOn: d.checkedOn, result: e.result, by: ctx.actorId } });
    return changes;
  },

  /** Repair or replace; a replacement resets the manufacture, service and test dates. Back in service when no critical defect is open. */
  'defect.resolve': async (conn, raw, ctx) => {
    const d = resolveSchema.parse(raw);
    requireRole(ctx, 'TECHNICIAN');
    const [x] = await conn.query('SELECT * FROM defects WHERE id = ? FOR UPDATE', [d.defectId]);
    if (!x) throw new NotFoundError('Defect');
    const a = await lockAsset(conn, x.asset, ctx);
    invariant(x.status === 'OPEN', 'Defect is already resolved');
    const changes: Change[] = [];
    if (d.action === 'REPLACED') {
      invariant(d.newManufactured! <= today(), 'Manufacture date is in the future');
      await conn.query('UPDATE assets SET manufactured = ?, last_service = ?, last_test = ? WHERE code = ?', [d.newManufactured, today(), today(), a.code]);
      const all = await conn.query("SELECT * FROM defects WHERE asset = ? AND status = 'OPEN'", [a.code]);
      await conn.query("UPDATE defects SET status = 'RESOLVED', resolved_on = ?, action = 'REPLACED', resolved_by = ? WHERE asset = ? AND status = 'OPEN'", [today(), ctx.actorId, a.code]);
      for (const r of all) changes.push(defectChange({ ...r, status: 'RESOLVED', resolved_on: today(), action: 'REPLACED' }, a.site));
    } else {
      await conn.query("UPDATE defects SET status = 'RESOLVED', resolved_on = ?, action = 'REPAIRED', resolved_by = ? WHERE id = ?", [today(), ctx.actorId, x.id]);
      changes.push(defectChange({ ...x, status: 'RESOLVED', resolved_on: today(), action: 'REPAIRED' }, a.site));
    }
    const [crit] = await conn.query("SELECT id FROM defects WHERE asset = ? AND status = 'OPEN' AND critical = 1", [a.code]);
    if (!crit) await conn.query('UPDATE assets SET out_of_service = 0 WHERE code = ?', [a.code]);
    changes.push(await assetChange(conn, a.code));
    return changes;
  },

  'service.record': async (conn, raw, ctx) => {
    const d = serviceSchema.parse(raw);
    requireRole(ctx, 'TECHNICIAN');
    const a = await lockAsset(conn, d.asset, ctx);
    invariant(!a.retired, 'Asset is retired');
    invariant(d.doneOn <= today() && d.doneOn >= a.manufactured, 'Service date is outside the asset life');
    if (d.kind === 'PRESSURE_TEST') invariant(a.type !== 'FIRE_BLANKET', 'Fire blankets are not pressure tested');
    await conn.query('INSERT IGNORE INTO services (asset, kind, done_on, technician) VALUES (?, ?, ?, ?)', [d.asset, d.kind, d.doneOn, ctx.actorId]);
    // A pressure test includes the annual service.
    await conn.query('UPDATE assets SET last_service = GREATEST(COALESCE(last_service, ?), ?) WHERE code = ?', [d.doneOn, d.doneOn, d.asset]);
    if (d.kind === 'PRESSURE_TEST') await conn.query('UPDATE assets SET last_test = GREATEST(COALESCE(last_test, ?), ?) WHERE code = ?', [d.doneOn, d.doneOn, d.asset]);
    return [await assetChange(conn, d.asset)];
  },

  'asset.retire': async (conn, raw, ctx) => {
    const d = retireSchema.parse(raw);
    requireRole(ctx, 'TECHNICIAN');
    const a = await lockAsset(conn, d.asset, ctx);
    invariant(!a.retired, 'Asset is already retired');
    await conn.query('UPDATE assets SET retired = ?, out_of_service = 1 WHERE code = ?', [d.reason, d.asset]);
    return [await assetChange(conn, d.asset)];
  },
};
