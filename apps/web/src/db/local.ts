import type { Table } from 'dexie';
import { assetStatus, type AssetType } from '@firecheck/shared';
import { BASE_STORES, BaseDb, type Pending } from './base';

export interface Asset extends Pending { id: string; site: string; location: string; type: AssetType; size: string; manufactured: string; lastCheck: string | null; lastService: string | null; lastTest: string | null; outOfService: boolean; retired: string | null }
export interface Check extends Pending { id: string; asset: string; checkedOn: string; result: 'PASS' | 'FAIL'; by: string }
export interface Defect extends Pending { id: string; asset: string; item: string; critical: boolean; status: 'OPEN' | 'RESOLVED'; raisedOn: string; resolvedOn: string | null; action: string | null }

class FirecheckDb extends BaseDb {
  declare assets: Table<Asset, string>;
  declare checks: Table<Check, string>;
  declare defects: Table<Defect, string>;

  constructor() {
    super('firecheck');
    this.version(1).stores({ ...BASE_STORES, assets: 'id, site, location', checks: 'id, asset, checkedOn', defects: 'id, asset, status' });
  }
}

export const db = new FirecheckDb();

export const ENTITY_TABLES: Record<string, string> = { asset: 'assets', check: 'checks', defect: 'defects' };

export const statusOf = (a: Asset, today: string) => assetStatus(a, today);
