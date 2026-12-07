import { z } from 'zod';
import { codeSchema, idSchema, isoDateSchema } from './sync';

export const ASSET_TYPES = {
  EXT_WATER: { label: 'Water extinguisher', serviceMonths: 12, testYears: 5, lifeYears: 20 },
  EXT_FOAM: { label: 'Foam extinguisher', serviceMonths: 12, testYears: 5, lifeYears: 20 },
  EXT_POWDER: { label: 'Powder extinguisher', serviceMonths: 12, testYears: 5, lifeYears: 20 },
  EXT_CO2: { label: 'CO2 extinguisher', serviceMonths: 12, testYears: 10, lifeYears: 20 },
  EXT_WET_CHEM: { label: 'Wet chemical extinguisher', serviceMonths: 12, testYears: 5, lifeYears: 20 },
  HOSE_REEL: { label: 'Hose reel', serviceMonths: 12, testYears: 5, lifeYears: 25 },
  FIRE_BLANKET: { label: 'Fire blanket', serviceMonths: 12, testYears: 0, lifeYears: 7 },
} as const;
export type AssetType = keyof typeof ASSET_TYPES;

export interface CheckItem { key: string; question: string; critical: boolean }

const COMMON: CheckItem[] = [
  { key: 'IN_PLACE', question: 'In its designated place and visible?', critical: true },
  { key: 'ACCESS', question: 'Access unobstructed?', critical: true },
  { key: 'SIGNAGE', question: 'Sign present and legible?', critical: false },
  { key: 'NO_DAMAGE', question: 'Free of damage, corrosion and leaks?', critical: true },
];
const EXTINGUISHER: CheckItem[] = [
  ...COMMON,
  { key: 'PIN_SEAL', question: 'Safety pin and tamper seal intact?', critical: true },
  { key: 'INSTRUCTIONS', question: 'Operating instructions readable?', critical: false },
];

/** The monthly visual checklist per equipment type. */
export function checklist(type: AssetType): CheckItem[] {
  if (type === 'HOSE_REEL') return [...COMMON, { key: 'HOSE_COND', question: 'Hose free of cracks and kinks?', critical: true }, { key: 'VALVE', question: 'Valve closed and not leaking?', critical: false }];
  if (type === 'FIRE_BLANKET') return [...COMMON, { key: 'TABS', question: 'Pull tabs accessible?', critical: true }];
  if (type === 'EXT_CO2') return [...EXTINGUISHER, { key: 'HORN', question: 'Horn and hose intact?', critical: true }];
  return [...EXTINGUISHER, { key: 'GAUGE', question: 'Pressure gauge needle in the green?', critical: true }];
}

/** Evaluate answers: any "no" fails the check; a "no" on a critical item takes the asset out of service. */
export function evaluate(type: AssetType, answers: Record<string, boolean>) {
  const items = checklist(type);
  const missing = items.filter((i) => answers[i.key] === undefined).map((i) => i.key);
  const failed = items.filter((i) => answers[i.key] === false);
  return { complete: missing.length === 0, missing, result: failed.length ? ('FAIL' as const) : ('PASS' as const), defects: failed.map((i) => ({ item: i.key, critical: i.critical })), outOfService: failed.some((i) => i.critical) };
}

const addMonths = (d: string, n: number) => {
  const t = new Date(`${d}T00:00:00Z`);
  t.setUTCMonth(t.getUTCMonth() + n);
  return t.toISOString().slice(0, 10);
};

export interface AssetDates { type: AssetType; manufactured: string; lastCheck: string | null; lastService: string | null; lastTest: string | null }

export function dueDates(a: AssetDates) {
  const t = ASSET_TYPES[a.type];
  return {
    check: a.lastCheck ? addMonths(a.lastCheck, 1) : a.manufactured,
    service: addMonths(a.lastService ?? a.manufactured, t.serviceMonths),
    test: t.testYears ? addMonths(a.lastTest ?? a.manufactured, t.testYears * 12) : null,
    endOfLife: addMonths(a.manufactured, t.lifeYears * 12),
  };
}

export type AssetStatus = 'OK' | 'CHECK_DUE' | 'SERVICE_DUE' | 'TEST_DUE' | 'OUT_OF_SERVICE' | 'END_OF_LIFE';

/** The most serious status wins: out of service, end of life, then overdue test, service and monthly check. */
export function assetStatus(a: AssetDates & { outOfService: boolean }, today: string): AssetStatus {
  const d = dueDates(a);
  if (a.outOfService) return 'OUT_OF_SERVICE';
  if (d.endOfLife <= today) return 'END_OF_LIFE';
  if (d.test && d.test <= today) return 'TEST_DUE';
  if (d.service <= today) return 'SERVICE_DUE';
  if (d.check <= today) return 'CHECK_DUE';
  return 'OK';
}

/** Compliance: share of active assets that are fully OK. */
export function compliance(statuses: AssetStatus[]): number {
  return statuses.length ? Math.round((statuses.filter((s) => s === 'OK').length / statuses.length) * 1000) / 10 : 100;
}

export const SERVICE_KINDS = ['ANNUAL', 'PRESSURE_TEST'] as const;

export const registerSchema = z.object({ id: codeSchema, site: codeSchema, location: z.string().regex(/^[A-Z0-9_./-]{2,40}$/), type: z.enum(Object.keys(ASSET_TYPES) as [AssetType, ...AssetType[]]), size: z.string().max(12), manufactured: isoDateSchema });
export const checkSchema = z.object({ id: idSchema, asset: codeSchema, checkedOn: isoDateSchema, answers: z.record(z.boolean()), note: z.string().max(200).optional() });
export const resolveSchema = z.object({ defectId: idSchema, action: z.enum(['REPAIRED', 'REPLACED']), newManufactured: isoDateSchema.optional() }).refine((r) => r.action !== 'REPLACED' || !!r.newManufactured, { message: 'A replacement needs its manufacture date', path: ['newManufactured'] });
export const serviceSchema = z.object({ asset: codeSchema, kind: z.enum(SERVICE_KINDS), doneOn: isoDateSchema });
export const retireSchema = z.object({ asset: codeSchema, reason: z.enum(['END_OF_LIFE', 'REMOVED', 'DAMAGED_BEYOND_REPAIR']) });
