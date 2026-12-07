import { assetStatus, compliance, type AssetStatus, type AssetType } from '@firecheck/shared';
import { Router } from 'express';
import { pool } from '../db/pool';
import { ah, ctxOf } from '../http/context';

export const domainRouter = Router();

/** Site compliance: status counts and the percentage of active equipment fully in order. */
domainRouter.get(
  '/reports/compliance',
  ah(async (_req, res) => {
    const ctx = ctxOf(res);
    if (!ctx.scopes.length) return res.json({ rows: [] });
    const assets = await pool.query('SELECT * FROM assets WHERE site IN (?) AND retired IS NULL', [ctx.scopes]);
    const today = new Date().toISOString().slice(0, 10);
    const bySite = new Map<string, AssetStatus[]>();
    for (const a of assets) {
      const s = assetStatus({ type: a.type as AssetType, manufactured: String(a.manufactured), lastCheck: a.last_check, lastService: a.last_service, lastTest: a.last_test, outOfService: !!a.out_of_service }, today);
      bySite.set(a.site, [...(bySite.get(a.site) ?? []), s]);
    }
    res.json({
      rows: [...bySite].map(([site, list]) => ({ site, assets: list.length, compliance: compliance(list), counts: Object.fromEntries([...new Set(list)].map((s) => [s, list.filter((x) => x === s).length])) })),
    });
  }),
);
