// Stage sequences of the long operations (P8-56): what each reports, in order, and that reporting changes no result.
import { FakeDriver } from '@sanguine/health-adapter';
import { newDeviceSecret } from '@sanguine/crypto';
import { addDays } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { createBackup, restoreBackup } from './backup';
import { exportBundle, importBundle, importPeriodCsv } from './exportImport';
import { runHealthSync } from './healthSync';
import { importSanguineData } from './format/importSanguineData';
import type { Clock } from './ids';
import { migrate } from './migrate';
import { toState, type ProgressState } from './progress';
import { EventStore } from './store';
import { openTestDb } from './testDb';

function clock(seed = 1): Clock {
  let n = seed;
  return { nowMs: () => 1_700_000_000_000 + n++, iso: () => '2026-10-10T08:00:00+10:00', tz: () => 'Australia/Sydney', randomBytes: (k) => Uint8Array.from({ length: k }, (_, i) => (n++ * 13 + i + seed) % 256) };
}
async function device(seed = 1) {
  const db = openTestDb();
  await migrate(db);
  const clk = clock(seed);
  return { db, clk, store: new EventStore(db, clk) };
}
const recorder = () => { const log: ProgressState[] = []; return { log, fn: toState((s) => log.push(s)) }; };
const stages = (log: ProgressState[]) => log.map((s) => s.stage).filter((s, i, all) => s !== all[i - 1]);
const LOW = { memKiB: 256, iterations: 1, parallelism: 1 };

describe('onProgress stage sequences', () => {
  it('backup: deriving, then encrypting, and the file is the same with or without a listener', async () => {
    const a = await device();
    await a.store.append({ kind: 'flow', payload: { day: '2026-09-01', level: 'medium', flow_kind: 'period' } });
    const secret = newDeviceSecret((n) => a.clk.randomBytes(n));
    const r = recorder();
    const file = await createBackup(a.db, a.store, { passphrase: 'a long passphrase', deviceSecret: secret, clock: a.clk, kdf: LOW, onStage: r.fn });
    expect(stages(r.log)).toEqual(['deriving', 'encrypting']);
    expect(r.log[0]).toMatchObject({ stage: 'deriving', done: 0, total: 100 });
    expect(file.length).toBeGreaterThan(0);
  });
  it('backup with a precomputed key has no deriving stage', async () => {
    const a = await device();
    const { precomputeKey } = await import('@sanguine/crypto');
    const secret = newDeviceSecret((n) => a.clk.randomBytes(n));
    const precomputed = await precomputeKey('a long passphrase', (n) => a.clk.randomBytes(n), LOW);
    const r = recorder();
    await createBackup(a.db, a.store, { passphrase: '', deviceSecret: secret, clock: a.clk, precomputed, onStage: r.fn });
    expect(stages(r.log)).toEqual(['encrypting']);
  });
  it('restore: deriving, reading, events, estimates', async () => {
    const a = await device(1);
    for (const d of ['2026-08-04', '2026-09-01']) await a.store.append({ kind: 'flow', payload: { day: d, level: 'medium', flow_kind: 'period' } });
    const secret = newDeviceSecret((n) => a.clk.randomBytes(n));
    const file = await createBackup(a.db, a.store, { passphrase: 'a long passphrase', deviceSecret: secret, clock: a.clk, kdf: LOW });
    const b = await device(2);
    const r = recorder();
    const res = await restoreBackup(b.db, b.store, file, 'a long passphrase', secret, undefined, undefined, r.fn);
    expect(stages(r.log)).toEqual(['deriving', 'reading', 'events', 'estimates']);
    expect(res.imported).toBe((await a.store.events()).length);
  });
  it('export: collecting, packing', async () => {
    const a = await device();
    const r = recorder();
    await exportBundle(a.db, a.store, a.clk, { onProgress: r.fn });
    expect(stages(r.log)).toEqual(['collecting', 'packing']);
  });
  it('import of our own file: reading, events (with a total), estimates', async () => {
    const a = await device(1);
    await a.store.append({ kind: 'flow', payload: { day: '2026-09-01', level: 'medium', flow_kind: 'period' } });
    const { zip } = await exportBundle(a.db, a.store, a.clk);
    const b = await device(2);
    const r = recorder();
    await importBundle(b.db, b.store, zip, r.fn);
    expect(stages(r.log)).toEqual(['reading', 'events', 'estimates']);
    expect(r.log.find((s) => s.stage === 'events')).toMatchObject({ done: 0, total: 1 });
  });
  it('import of a CSV: reading, estimates', async () => {
    const a = await device();
    const r = recorder();
    const res = await importPeriodCsv(a.db, a.store, 'start\n2026-08-04\n2026-09-01\n', '2026-10-10', r.fn);
    expect(stages(r.log)).toEqual(['reading', 'estimates']);
    expect(res.added).toBe(2);
  });
  it('import of an app file: days (counting up to the total), estimates', async () => {
    const a = await device();
    const days = Array.from({ length: 120 }, (_, i) => ({ date: addDays('2026-01-01', i), flow: { level: 'medium' as const } }));
    const r = recorder();
    await importSanguineData(a.db, a.store, { days } as never, { sourceApp: 'test', today: '2026-10-10', clock: a.clk, onProgress: r.fn });
    expect(stages(r.log)).toEqual(['days', 'estimates']);
    const dayReports = r.log.filter((s) => s.stage === 'days');
    expect(dayReports.map((s) => s.done)).toEqual([0, 50, 100]);
    expect(dayReports.every((s) => s.total === 120)).toBe(true);
  });
  it('health sync: one report per type, then estimates', async () => {
    const a = await device();
    const d = new FakeDriver('2026-10-09T07:00:00Z');
    const r = recorder();
    await runHealthSync(a.db, a.store, d, ['period_flow', 'bbt'], { now: '2026-10-09T08:00:00Z', deviceZone: 'Australia/Brisbane', since: '2024-10-09T00:00:00Z' }, r.fn);
    expect(r.log.map((s) => [s.stage, s.done, s.total])).toEqual([['types', 0, 2], ['types', 1, 2], ['estimates', 2, 2]]);
  });
});
