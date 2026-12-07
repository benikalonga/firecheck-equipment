import { describe, expect, it } from 'vitest';
import { assetStatus, checklist, compliance, dueDates, evaluate, resolveSchema } from './firesafety';

describe('fire equipment', () => {
  it('builds checklists per type', () => {
    expect(checklist('EXT_POWDER').map((i) => i.key)).toContain('GAUGE');
    expect(checklist('EXT_CO2').map((i) => i.key)).toContain('HORN');
    expect(checklist('FIRE_BLANKET').map((i) => i.key)).not.toContain('PIN_SEAL');
  });

  it('fails checks and takes assets out of service on critical items', () => {
    const all = Object.fromEntries(checklist('EXT_FOAM').map((i) => [i.key, true]));
    expect(evaluate('EXT_FOAM', all)).toMatchObject({ complete: true, result: 'PASS', outOfService: false });
    expect(evaluate('EXT_FOAM', { ...all, SIGNAGE: false })).toMatchObject({ result: 'FAIL', outOfService: false, defects: [{ item: 'SIGNAGE', critical: false }] });
    expect(evaluate('EXT_FOAM', { ...all, GAUGE: false }).outOfService).toBe(true);
    expect(evaluate('EXT_FOAM', { IN_PLACE: true }).complete).toBe(false);
  });

  it('schedules checks, services, tests and end of life', () => {
    const a = { type: 'EXT_CO2' as const, manufactured: '2020-03-01', lastCheck: '2026-02-10', lastService: '2025-06-01', lastTest: null };
    expect(dueDates(a)).toEqual({ check: '2026-03-10', service: '2026-06-01', test: '2030-03-01', endOfLife: '2040-03-01' });
    expect(dueDates({ ...a, type: 'FIRE_BLANKET' }).test).toBeNull();
  });

  it('reports the most serious status', () => {
    const a = { type: 'EXT_WATER' as const, manufactured: '2020-03-01', lastCheck: '2026-02-10', lastService: '2025-06-01', lastTest: '2025-03-01', outOfService: false };
    expect(assetStatus(a, '2026-03-01')).toBe('OK');
    expect(assetStatus(a, '2026-03-10')).toBe('CHECK_DUE');
    expect(assetStatus(a, '2026-06-02')).toBe('SERVICE_DUE');
    expect(assetStatus({ ...a, lastTest: null }, '2026-03-01')).toBe('TEST_DUE');
    expect(assetStatus({ ...a, outOfService: true }, '2026-03-01')).toBe('OUT_OF_SERVICE');
    expect(assetStatus({ ...a, type: 'FIRE_BLANKET', manufactured: '2019-01-01' }, '2026-03-01')).toBe('END_OF_LIFE');
  });

  it('computes compliance and validates replacements', () => {
    expect(compliance(['OK', 'OK', 'CHECK_DUE', 'OK'])).toBe(75);
    expect(compliance([])).toBe(100);
    expect(resolveSchema.safeParse({ defectId: crypto.randomUUID(), action: 'REPLACED' }).success).toBe(false);
  });
});
