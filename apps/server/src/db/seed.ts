import { emit } from '../sync/engine';
import { pool, withTx } from './pool';

/** SITE_01: equipment on three floors of building B1, located by codes only. */
const ASSETS = [
  ['FX-0001', 'B1/F0/ENTRANCE', 'EXT_WATER', '9L'], ['FX-0002', 'B1/F0/ENTRANCE', 'EXT_CO2', '2KG'], ['FX-0003', 'B1/F0/KITCHEN', 'EXT_WET_CHEM', '6L'],
  ['FX-0004', 'B1/F0/KITCHEN', 'FIRE_BLANKET', '1.2M'], ['FX-0005', 'B1/F1/STAIR_N', 'EXT_FOAM', '6L'], ['FX-0006', 'B1/F1/SERVER', 'EXT_CO2', '5KG'],
  ['FX-0007', 'B1/F1/STAIR_S', 'HOSE_REEL', '30M'], ['FX-0008', 'B1/F2/STAIR_N', 'EXT_FOAM', '6L'], ['FX-0009', 'B1/F2/PLANT', 'EXT_POWDER', '9KG'],
  ['FX-0010', 'B1/F2/STAIR_S', 'HOSE_REEL', '30M'],
] as const;

async function main(): Promise<void> {
  const year = new Date().getUTCFullYear();
  await withTx(async (conn) => {
    for (const [i, [code, location, type, size]] of ASSETS.entries()) {
      const manufactured = `${year - 1 - (i % 6)}-0${1 + (i % 9)}-15`;
      const res = await conn.query("INSERT IGNORE INTO assets (code, site, location, type, size, manufactured, last_service, last_test) VALUES (?, 'SITE_01', ?, ?, ?, ?, ?, ?)", [code, location, type, size, manufactured, manufactured, manufactured]);
      if (res.affectedRows) await emit(conn, [{ entity: 'asset', id: code, scope: 'SITE_01', data: { id: code, site: 'SITE_01', location, type, size, manufactured, lastCheck: null, lastService: manufactured, lastTest: manufactured, outOfService: false, retired: null } }]);
    }
  });
  console.log('Seed complete.');
  await pool.end();
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
