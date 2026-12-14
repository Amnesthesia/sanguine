import { addDays, analyzeCycles, type DailyLog, diffDays, type EngineSettings, type History, type ISODate, predict } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { phaseOn } from '@/features/guidance/guidance';
import { cleanText, DEFAULT_RULES, eventRange, isCheckInEvent, MAX_TEXT, planReminders, REMINDER_CATEGORY, REMINDER_HOUR, reminderActionRoute, reminderActions, reminderBody, reminderCategory, type ReminderRule, reminderText } from './plan';

const S: EngineSettings = { lifeStates: [], recencyLambda: 1, window: 12 };
function hist(): History {
  const starts: ISODate[] = ['2026-09-30'];
  for (const l of [29, 28, 29, 28]) starts.unshift(addDays(starts[0] as ISODate, -l));
  return { cycles: starts.map((s, i) => ({ id: `c${i}`, start: s, quality: 'valid' as const })), temperatures: [], lh: [], mucus: [], cervix: [], logs: [] };
}
const today = '2026-10-01';
const p = predict(hist(), S, today);
const on = { enabled: true, late: false, descriptive: false, fertility: true, today, nowHour: 8 };

describe('planReminders (D-090)', () => {
  it('the defaults: 3 days before ovulation, 3 and 1 days before the period and on its most likely day, at 09:00, earliest first', () => {
    const plans = planReminders(p, DEFAULT_RULES, on);
    const period = p.nextPeriod?.point as string; // D-164: the most likely day, not the start of the 80% range
    const ov = p.ovulation?.i80.lo as string;
    expect(plans.map((x) => [x.event, x.fireDate])).toEqual([['ovulation', addDays(ov, -3)], ['period', addDays(period, -3)], ['period', addDays(period, -1)], ['period', period]]);
    expect(plans.every((x) => x.hour === REMINDER_HOUR)).toBe(true);
    expect(plans[1]?.lo).toBe(3);
    expect(plans[2]?.lo).toBe(1);
    expect(plans[2]?.hi).toBeGreaterThan(1);
    expect(plans[3]?.lo).toBe(0);
  });
  it('a period reminder counts back from the most likely day, which lies inside the 80% range', () => {
    const n = p.nextPeriod;
    expect(eventRange(p, 'period')).toEqual({ lo: n?.point, hi: n?.i80.hi });
    expect((n?.point as string) > (n?.i80.lo as string)).toBe(true);
  });
  it('the fertile window counts back from its first likely day, and needs at least two days', () => {
    const plans = planReminders(p, [{ id: 'f', days: 2, event: 'fertile' }], on);
    expect(plans[0]?.fireDate).toBe(addDays(eventRange(p, 'fertile')?.lo as string, -2));
    expect(eventRange({ ...p, fertileDays: [{ date: '2026-10-12', pInWindow: 0.9 }] }, 'fertile')).toBeUndefined();
  });
  it('no ovulation or fertile reminders without the fertility tools (under 18, or the estimate hidden)', () => {
    expect(planReminders(p, DEFAULT_RULES, { ...on, fertility: false }).map((x) => x.event)).toEqual(['period', 'period', 'period']);
  });
  it('nothing when off, paused, without a prediction, or when the moment has passed', () => {
    expect(planReminders(p, DEFAULT_RULES, { ...on, enabled: false })).toEqual([]);
    expect(planReminders(undefined, DEFAULT_RULES, on)).toEqual([]);
    const paused = predict(hist(), { ...S, lifeStates: [{ kind: 'pregnant', since: '2026-09-01' }] }, today);
    expect(planReminders(paused, DEFAULT_RULES, on)).toEqual([]);
    const fire = addDays(p.nextPeriod?.point as string, -1);
    const one = [{ id: 'x', days: 1, event: 'period' as const }];
    expect(planReminders(p, one, { ...on, today: addDays(fire, 1) })).toEqual([]);
    expect(planReminders(p, one, { ...on, today: fire, nowHour: 10 })).toEqual([]);
    expect(planReminders(p, one, { ...on, today: fire, nowHour: 8 })[0]?.fireDate).toBe(fire);
  });
});

describe('late period (D-090)', () => {
  it('fires the morning after the 80% range ends, once, and not once that day has passed', () => {
    const hi = p.nextPeriod?.i80.hi as string;
    const late = planReminders(p, [], { ...on, late: true });
    expect(late).toEqual([{ id: 'late', event: 'late', fireDate: addDays(hi, 1), hour: REMINDER_HOUR, descriptive: false, lo: 0, hi: 0 }]);
    expect(planReminders(p, [], { ...on, late: true, today: addDays(hi, 2) })).toEqual([]);
    expect(planReminders(p, [], { ...on, late: false })).toEqual([]);
    expect(reminderText(late[0] as never).key).toBe('notifications.body.late');
  });
});

describe('reminderText', () => {
  it('a period counts days to its most likely day; other estimates give a range, or "from today" when it starts on the day', () => {
    expect(reminderText({ event: 'period', lo: 3, hi: 8 })).toEqual({ key: 'notifications.body.period', params: { n: 3 } });
    expect(reminderText({ event: 'period', lo: 1, hi: 4 })).toEqual({ key: 'notifications.body.periodTomorrow', params: {} });
    expect(reminderText({ event: 'period', lo: 0, hi: 3 })).toEqual({ key: 'notifications.body.periodNow', params: {} });
    expect(reminderText({ event: 'ovulation', lo: 3, hi: 8 })).toEqual({ key: 'notifications.body.ovulation', params: { lo: 3, hi: 8 } });
    expect(reminderText({ event: 'ovulation', lo: 0, hi: 4 })).toEqual({ key: 'notifications.body.ovulationNow', params: { hi: 4 } });
  });
});

describe('phase reminders (D-152)', () => {
  // four completed 28-29 day cycles, the open one started 2026-09-30: today is cycle day 2, follicular starts after the bleed
  const settings = S;
  const cycles = analyzeCycles(hist(), settings).map((c) => c.record);
  const phase = { cycles, showEstimate: true };
  const D = (event: ReminderRule['event'], days = 0): ReminderRule => ({ id: `${event}-${days}`, days, event });
  const runDays = (want: string): string[] => {
    const out: string[] = [];
    for (let i = 0; i < 70; i++) {
      const d = addDays('2026-09-30', i);
      const g = phaseOn({ date: d, today, prediction: p, cycles, showEstimate: true });
      if (g && (want === 'follicular' ? g.phase === 'follicular' : g.phase === 'luteal' || g.phase === 'premenstrual')) out.push(d);
    }
    return out;
  };
  it('early is the first half of the follicular run, late the second, and the pair covers the run with no gap', () => {
    const run = runDays('follicular');
    expect(run.length).toBeGreaterThanOrEqual(4);
    const early = eventRange(p, 'follicularEarly', { ...phase, today });
    const late = eventRange(p, 'follicularLate', { ...phase, today });
    expect(early?.lo).toBe(run[0]);
    expect(late?.hi).toBe(run[run.length - 1]);
    expect(addDays(early?.hi as string, 1)).toBe(late?.lo);
    expect(late?.lo).toBe(run[Math.floor(run.length / 2)]); // the midpoint belongs to late
  });
  it('the luteal run starts the day after ovulation, or on it when the estimate is hidden', () => {
    const shown = eventRange(p, 'lutealEarly', { ...phase, today })?.lo as string;
    const hidden = eventRange(p, 'lutealEarly', { cycles, showEstimate: false, today })?.lo as string;
    expect(diffDays(shown, hidden)).toBe(2); // the ovulatory day and one either side are follicular/luteal again
  });
  it('nothing for a late period or a suspended prediction', () => {
    const lateToday = addDays(p.nextPeriod?.i80.hi as string, 3);
    expect(planReminders(predict(hist(), S, lateToday), [D('lutealLate'), D('follicularLate')], { ...on, today: lateToday, phase })).toEqual([]);
    const paused = predict(hist(), { ...S, lifeStates: [{ kind: 'pregnant', since: '2026-09-01' }] }, today);
    expect(planReminders(paused, [D('lutealLate')], { ...on, phase })).toEqual([]);
  });
  it('luteal runs from the day after ovulation to the end of the premenstrual days', () => {
    const run = runDays('luteal');
    expect(run.length).toBeGreaterThanOrEqual(4);
    expect(eventRange(p, 'lutealEarly', { ...phase, today })?.lo).toBe(run[0]);
    expect(eventRange(p, 'lutealLate', { ...phase, today })?.hi).toBe(run[run.length - 1]);
  });
  it('fires on the first day of the half, 09:00, and counts back N days', () => {
    const lo = eventRange(p, 'lutealLate', { ...phase, today })?.lo as string;
    const plans = planReminders(p, [D('lutealLate'), D('lutealLate', 2)], { ...on, phase });
    expect(plans.map((x) => [x.event, x.fireDate, x.hour])).toEqual([['lutealLate', addDays(lo, -2), 9], ['lutealLate', lo, 9]]);
  });
  it('nothing without a phase context, or once the half has started', () => {
    expect(planReminders(p, [D('follicularLate')], on)).toEqual([]);
    const lo = eventRange(p, 'lutealEarly', { ...phase, today })?.lo as string;
    expect(planReminders(p, [D('lutealEarly')], { ...on, today: addDays(lo, 1), phase })).toEqual([]);
  });
  it('a wide ovulation estimate still sends them (D-164): follicular from the day after the period, luteal from the day after the range', () => {
    const ov = p.ovulation as NonNullable<typeof p.ovulation>;
    const wide = { ...p, ovulation: { ...ov, i80: { lo: addDays(ov.i80.lo, -3), hi: addDays(ov.i80.hi, 2) } } };
    expect(diffDays(wide.ovulation.i80.hi, wide.ovulation.i80.lo)).toBeGreaterThan(12); // uncertain (D-098)
    const plans = planReminders(wide, [D('follicularEarly'), D('lutealEarly')], { ...on, phase });
    expect(plans.map((x) => x.event)).toEqual(['follicularEarly', 'lutealEarly']);
    expect(plans[0]?.fireDate).toBe(eventRange(p, 'follicularEarly', { ...phase, today })?.lo); // the follicular start does not move
    expect(plans[1]?.fireDate).toBe(addDays(wide.ovulation.i80.hi, 1)); // never inside the range Today leaves unplaced
    for (const x of plans) {
      const g = phaseOn({ date: x.fireDate, today, prediction: wide, cycles, showEstimate: true });
      expect(x.event === 'follicularEarly' ? ['follicular'] : ['luteal', 'premenstrual']).toContain(g?.phase); // reminder and Today's card agree
      expect(g?.reason).toBeUndefined();
    }
  });
  it('are not fertility events: they survive the fertility gate and the hidden estimate', () => {
    const plans = planReminders(p, [D('follicularLate'), D('lutealEarly')], { ...on, fertility: false, phase: { cycles, showEstimate: false } });
    expect(plans.map((x) => x.event).sort()).toEqual(['follicularLate', 'lutealEarly']);
  });
  it('the defaults start the follicular and the luteal phase', () => {
    expect(DEFAULT_RULES.map((r) => `${r.event}:${r.days}`)).toEqual(['follicularEarly:0', 'ovulation:3', 'lutealEarly:0', 'period:3', 'period:1', 'period:0', 'symptoms:1']);
    expect(planReminders(p, DEFAULT_RULES, { ...on, phase }).map((x) => x.event)).toEqual(expect.arrayContaining(['follicularEarly', 'lutealEarly']));
  });
});

describe('own text and the body (D-152)', () => {
  const t = (k: string) => k;
  const base = { id: 'x', event: 'period' as const, fireDate: '2026-10-10', hour: 9, descriptive: false, lo: 3, hi: 8 };
  it('own text is trimmed, cut at the limit and dropped when empty', () => {
    expect(cleanText('  hello ')).toBe('hello');
    expect(cleanText('   ')).toBeUndefined();
    expect(cleanText(undefined)).toBeUndefined();
    expect(cleanText('a'.repeat(300))).toHaveLength(MAX_TEXT);
  });
  it('a plan carries the rule text, and a blank text is not carried', () => {
    const lo = eventRange(p, 'period')?.lo as string;
    const plans = planReminders(p, [{ id: 'a', days: 1, event: 'period', text: ' Breathe. ' }, { id: 'b', days: 2, event: 'period', text: ' ' }], on);
    expect(plans.find((x) => x.id === 'a')?.text).toBe('Breathe.');
    expect('text' in (plans.find((x) => x.id === 'b') as object)).toBe(false);
    expect(plans.find((x) => x.id === 'a')?.fireDate).toBe(addDays(lo, -1));
  });
  it('own text shows even with details off; then details; then the discreet default', () => {
    expect(reminderBody({ ...base, text: 'Be kind to yourself' }, t)).toBe('Be kind to yourself');
    expect(reminderBody({ ...base, descriptive: true }, t)).toBe('notifications.body.period');
    expect(reminderBody(base, t)).toBe('notifications.defaultBody');
  });
  it('a phase reminder\'s discreet default is the feeling check-in, and its details name the phase', () => {
    expect(reminderBody({ ...base, event: 'lutealLate' }, t)).toBe('notifications.discreetBody.phase');
    expect(reminderBody({ ...base, event: 'lutealLate', descriptive: true }, t)).toBe('notifications.body.lutealLate');
    expect(reminderText({ event: 'follicularEarly', lo: 0, hi: 3 })).toEqual({ key: 'notifications.body.follicularEarly', params: {} });
  });
});

describe('usual-symptoms reminder (D-164)', () => {
  // six closed 28-day cycles with cramps logged 2 to 1 days before each next start, and headache on cycle day 10; the open cycle starts 2026-10-01
  const lens = [28, 28, 28, 28, 28, 28];
  const starts: ISODate[] = ['2026-10-01'];
  for (const l of lens) starts.unshift(addDays(starts[0] as ISODate, -l));
  const sym = (date: ISODate, code: string): DailyLog => ({ date, symptoms: [{ code, intensity: 1 }] });
  const logs = starts.slice(1).flatMap((s) => [sym(addDays(s, -2), 'cramps'), sym(addDays(s, -1), 'cramps')])
    .concat(starts.slice(0, -1).map((s) => sym(addDays(s, 9), 'headache')));
  const h: History = { cycles: starts.map((s, i) => ({ id: `c${i}`, start: s, quality: 'valid' as const })), temperatures: [], lh: [], mucus: [], cervix: [], logs };
  const t0 = '2026-10-03';
  const q = predict(h, S, t0);
  const cycles = analyzeCycles(h, S).map((c) => c.record);
  const ctx = { cycles, showEstimate: true, logs };
  const rule = (days: number): ReminderRule => ({ id: `s${days}`, days, event: 'symptoms' });

  it('fires the day before the next run of days her logs show a symptom on, naming it', () => {
    const plans = planReminders(q, [rule(1)], { ...on, today: t0, phase: ctx });
    expect(plans).toHaveLength(1);
    expect(plans[0]?.codes).toEqual(['headache']);
    expect(plans[0]?.fireDate).toBe(addDays(eventRange(q, 'symptoms', { ...ctx, today: t0 })?.lo as string, -1));
  });
  it('the premenstrual run lines up with days before the period, so it is found in the coming cycle too', () => {
    const later = addDays('2026-10-01', 15);
    const r = eventRange(predict(h, S, later), 'symptoms', { ...ctx, today: later });
    expect(r?.codes).toEqual(['cramps']);
    expect(diffDays(q.nextPeriod?.point as string, r?.lo as string)).toBeLessThanOrEqual(3);
  });
  it('a run that has started is not sent again each morning, and nothing without logs or with the switch off', () => {
    const lo = eventRange(q, 'symptoms', { ...ctx, today: t0 })?.lo as string;
    const next = eventRange(q, 'symptoms', { ...ctx, today: addDays(lo, 1) });
    expect(next === undefined || next.lo > lo).toBe(true);
    expect(planReminders(q, [rule(0)], { ...on, today: t0, phase: { cycles, showEstimate: true } })).toEqual([]);
  });
  it('the body names the symptoms with details on; off, it is the feeling check-in', () => {
    const t = (k: string, v?: Record<string, number | string>) => (v ? `${k}|${JSON.stringify(v)}` : k);
    const base = { id: 's', event: 'symptoms' as const, fireDate: '2026-10-10', hour: 9, descriptive: true, lo: 1, hi: 3, codes: ['cramps', 'headache'] };
    expect(reminderBody(base, (k, v) => (k.startsWith('symptom.') ? k.slice(8).toUpperCase() : t(k, v)))).toBe('notifications.body.symptomsTomorrow|{"names":"cramps, headache"}');
    expect(reminderBody({ ...base, descriptive: false }, t)).toBe('notifications.discreetBody.phase');
    expect(isCheckInEvent('symptoms')).toBe(true);
    expect(isCheckInEvent('period')).toBe(false);
  });
});

describe('period-start actions on the reminder (P8-48)', () => {
  const plans = (descriptive: boolean) => planReminders(p, DEFAULT_RULES, { ...on, late: true, descriptive });
  const period = (descriptive: boolean) => plans(descriptive).filter((x) => x.event === 'period');
  it('only the reminder for the most likely day and the late reminder carry actions: "started today" is wrong a day or two before', () => {
    expect(period(true).map((x) => [x.lo, reminderCategory(x) !== undefined])).toEqual([[3, false], [1, false], [0, true]]);
    expect(reminderCategory(plans(true).find((x) => x.event === 'late') as never)).toBe(REMINDER_CATEGORY.descriptive);
    expect(plans(true).filter((x) => x.event !== 'period' && x.event !== 'late').every((x) => reminderCategory(x) === undefined)).toBe(true);
  });
  it('details on: Started today and Not yet; details off (the default): one neutral Open that names no period', () => {
    const t = (k: string) => ({ 'notifications.actions.startedToday': 'Started today', 'notifications.actions.notYet': 'Not yet', 'notifications.actions.open': 'Open' })[k] ?? k;
    const on = reminderActions(true, t);
    expect(on.map((a) => [a.identifier, a.buttonTitle, a.options.opensAppToForeground])).toEqual([['startedToday', 'Started today', true], ['notYet', 'Not yet', false]]);
    const off = reminderActions(false, t);
    expect(off.map((a) => [a.identifier, a.buttonTitle, a.options.opensAppToForeground])).toEqual([['open', 'Open', true]]);
    expect(off).toHaveLength(1);
    expect(reminderCategory(period(false).at(-1) as never)).toBe(REMINDER_CATEGORY.discreet);
    expect(reminderCategory(period(true).at(-1) as never)).toBe(REMINDER_CATEGORY.descriptive);
  });
  it('category ids avoid the characters expo-notifications warns about', () => {
    for (const id of Object.values(REMINDER_CATEGORY)) expect(id).not.toMatch(/[:-]/);
  });
  it('a response maps to a route: Started today opens Today, never logs; Open and a plain tap open the log sheet; Not yet does nothing', () => {
    const DEFAULT = 'expo.modules.notifications.actions.DEFAULT';
    expect(reminderActionRoute('startedToday', '/log')).toEqual({ pathname: '/today', params: { start: 'today' } });
    expect(reminderActionRoute('open', '/log')).toEqual({ pathname: '/log' });
    expect(reminderActionRoute(DEFAULT, '/log')).toEqual({ pathname: '/log' });
    expect(reminderActionRoute('notYet', '/log')).toBeUndefined();
    expect(reminderActionRoute(DEFAULT, '/elsewhere')).toBeUndefined(); // only the one known route is followed, whatever the data says
    expect(reminderActionRoute('startedToday', undefined)).toBeUndefined();
    expect(reminderActionRoute('somethingElse', '/log')).toBeUndefined();
  });
});
