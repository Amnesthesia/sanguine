import type { ISODate } from '@sanguine/engine';
import { beforeEach, describe, expect, it } from 'vitest';
import type { Database } from '@/data/database';
import { migrate } from '@/data/migrate';
import { EventStore } from '@/data/store';
import { openTestDb } from '@/data/testDb';
import { setFlow } from '@/features/logging/actions';
import { undoRemoval } from '@/features/logging/removeEntry';
import { applyPeriodEdit } from './periodEditApply';
import { periodEditDiff } from './periodEditDiff';

let n = 0;
let db: Database;
let store: EventStore;
beforeEach(async () => {
  db = openTestDb(); await migrate(db);
  store = new EventStore(db, { nowMs: () => 1_700_000_000_000 + n++, iso: () => '2026-11-18T08:00:00+10:00', tz: () => 'Australia/Brisbane', randomBytes: (k) => Uint8Array.from({ length: k }, (_, i) => (n + i) % 256) });
});
const set = (...d: string[]) => new Set(d as ISODate[]);
const cycles = () => db.all<{ start_day: string; end_day: string }>('SELECT start_day, end_day FROM cycle ORDER BY start_day');
const TODAY = '2026-11-18' as ISODate;

describe('applyPeriodEdit', () => {
  it('writes a painted run with the flow for each period day, in one batch', async () => {
    const diff = periodEditDiff(set(), set('2026-11-03', '2026-11-04', '2026-11-05'), TODAY);
    const rows = await applyPeriodEdit(store, diff, (d) => (d === 1 ? 'heavy' : 'medium'));
    expect(rows).toHaveLength(3);
    expect(await cycles()).toEqual([{ start_day: '2026-11-03', end_day: '2026-11-05' }]);
    expect((await db.get<{ flow: string }>("SELECT flow FROM daily_log WHERE day = '2026-11-03'"))?.flow).toBe('heavy');
  });
  it('trims a run by writing no flow on the unpainted days', async () => {
    for (const d of ['2026-11-03', '2026-11-04', '2026-11-05']) await setFlow(store, d as ISODate, 'medium');
    await applyPeriodEdit(store, periodEditDiff(set('2026-11-03', '2026-11-04', '2026-11-05'), set('2026-11-03'), TODAY), () => 'medium');
    expect(await cycles()).toEqual([{ start_day: '2026-11-03', end_day: '2026-11-03' }]);
  });
  it('retracts the period end marker of an unpainted day (an imported period), and Undo restores it', async () => {
    await setFlow(store, '2026-11-03', 'medium');
    await store.append({ kind: 'period.end', payload: { day: '2026-11-06' } });
    expect(await cycles()).toEqual([{ start_day: '2026-11-03', end_day: '2026-11-06' }]);
    const rows = await applyPeriodEdit(store, periodEditDiff(set('2026-11-03', '2026-11-04', '2026-11-05', '2026-11-06'), set('2026-11-03'), TODAY), () => 'medium');
    expect(rows.some((r) => r.kind === 'retract')).toBe(true);
    expect(await cycles()).toEqual([{ start_day: '2026-11-03', end_day: '2026-11-03' }]);
    await undoRemoval(store, rows);
    expect(await cycles()).toEqual([{ start_day: '2026-11-03', end_day: '2026-11-06' }]);
  });
  it('writes her "same period?" answer on the later start; Undo takes everything back', async () => {
    await setFlow(store, '2026-11-01', 'medium');
    const diff = periodEditDiff(set('2026-11-01'), set('2026-11-01', '2026-11-06'), TODAY);
    expect(diff.asks).toHaveLength(1);
    const rows = await applyPeriodEdit(store, diff, () => 'medium', false);
    expect((await cycles()).map((c) => c.start_day)).toEqual(['2026-11-01', '2026-11-06']);
    await undoRemoval(store, rows);
    expect(await cycles()).toEqual([{ start_day: '2026-11-01', end_day: '2026-11-01' }]);
  });
});
