import { type EngineSettings, type History, type ISODate, type Prediction, predict } from '@sanguine/engine';
import { describe, expect, it } from 'vitest';
import { addDays } from '@sanguine/engine';
import { dialModel } from './dialModel';
import { buildToday, SHOW_OVULATION_ESTIMATE } from './todayModel';

const S: EngineSettings = { lifeStates: [], recencyLambda: 1, window: 12 };
const start = '2026-10-01';
function hist(lengths: number[], last: ISODate = start, bleed = 4): History {
  const starts: ISODate[] = [last];
  for (let i = lengths.length - 1; i >= 0; i--) starts.unshift(addDays(starts[0] as ISODate, -(lengths[i] as number)));
  return { cycles: starts.map((s, i) => ({ id: `c${i}`, start: s, end: addDays(s, bleed), quality: 'valid' as const })), temperatures: [], lh: [], mucus: [], cervix: [], logs: [] };
}
const view = (h: History, today: ISODate, over: Partial<Parameters<typeof buildToday>[0]> = {}, s: EngineSettings = S) =>
  buildToday({ prediction: predict(h, s, today), hasCycles: h.cycles.length > 0, today, showEstimate: true, todayFlow: undefined, ...over });

describe('flag', () => {
  it('SHOW_OVULATION_ESTIMATE ships true (R-01)', () => expect(SHOW_OVULATION_ESTIMATE).toBe(true));
});

describe('headline states', () => {
  it('no period logged: empty state with the two fixed lines', () => {
    const v = view({ cycles: [], temperatures: [], lh: [], mucus: [], cervix: [], logs: [] }, '2026-10-10', { hasCycles: false });
    expect(v.state).toBe('empty');
    expect(v.headline.key).toBe('today.empty.title');
    expect(v.subtitle?.key).toBe('today.empty.body');
    expect(v.estimate).toBeUndefined();
  });
  it('period in progress: day number and logged flow', () => {
    const v = view(hist([28, 30, 29]), '2026-10-02', { todayFlow: 'medium' });
    expect(v.state).toBe('inProgress');
    expect(v.headline).toEqual({ key: 'today.periodInProgress', params: { day: 2 } });
    expect(v.subtitle).toEqual({ key: 'today.periodLogged', params: { flow: 'medium' } });
  });
  it('predicted: days to the most likely date, with the 80% range and a confidence word under it (D-164)', () => {
    const v = view(hist([28, 30, 29]), '2026-10-10');
    expect(v.state).toBe('predicted');
    // A: next 27 Oct - 2 Nov, most likely 30 Oct, today 10 Oct -> 20 days
    expect(v.headline).toEqual({ key: 'today.periodIn', params: { n: 20 } });
    expect(v.subtitle).toEqual({ key: 'today.mostLikelyRange', params: { range: '27 Oct – 2 Nov', date: '30 Oct' } });
    expect(v.confidence).toBe('medium');
  });
  it('near and on the most likely day: tomorrow, today, then any day now with the range end (D-164)', () => {
    const h = hist([28, 30, 29]);
    expect(view(h, '2026-10-28').headline).toEqual({ key: 'today.periodIn', params: { n: 2 } });
    expect(view(h, '2026-10-29').headline).toEqual({ key: 'today.periodTomorrow' });
    const on = view(h, '2026-10-30');
    expect(on.headline).toEqual({ key: 'today.periodToday' });
    expect(on.subtitle).toEqual({ key: 'today.likelyBy', params: { date: '2 Nov' } });
    expect(on.confidence).toBe('medium'); // still a range with a grade
    expect(view(h, '2026-11-01').headline).toEqual({ key: 'today.periodAnyDay' });
    expect(view(h, '2026-11-02').state).toBe('predicted');
    expect(view(h, '2026-11-03').state).toBe('late');
  });
  it('after the window: later than usual, nothing to do yet', () => {
    const v = view(hist([28, 30, 29]), '2026-11-10');
    expect(v.state).toBe('late');
    expect(v.headline.key).toBe('today.periodLater');
    expect(v.subtitle).toEqual({ key: 'today.periodLateRange', params: { range: '27 Oct – 2 Nov' } });
  });
  it('suspended by a life state names the state and shows no phase', () => {
    const s: EngineSettings = { ...S, lifeStates: [{ kind: 'hormonal_contraception', method: 'combined_pill', since: start }] };
    const v = view(hist([28, 30, 29]), '2026-10-10', {}, s);
    expect(v.state).toBe('suspended');
    expect(v.headline).toEqual({ key: 'today.suspended', params: { stateKey: 'settings.lifeState.options.hormonal' } });
    expect(v.estimate).toBeUndefined();
    expect(v.flags).toEqual([]);
  });
});

describe('estimate card (R-01, §2.3, §8.5)', () => {
  it('always carries the fixed wording parameters and never a single fertile day', () => {
    const v = view(hist([28, 30, 29]), '2026-10-10');
    expect(v.estimate?.legal.key).toBe('legal.estimateCard');
    expect(v.estimate?.legal.params).toMatchObject({ point: '17 Oct', lo: '12', hi: '22 Oct' });
    expect(v.estimate?.uncertain).toBe(false); // arms of 5 days are within 6 (D-098)
    expect(v.estimate?.title).toMatchObject({ key: 'today.ovulationTitle' }); // the dates appear once, in the fixed sentence
  });
  it('an irregular history reads "estimate uncertain" and the dial draws no fertile band (§9.8 state 4, D-098)', () => {
    const h = hist([24, 38, 31, 45, 27, 36]);
    const v = view(h, '2026-10-10');
    expect(v.estimate?.uncertain).toBe(true);
    expect(v.estimate?.title).toEqual({ key: 'today.ovulationUncertainShort' });
    const dial = dialModel({ prediction: predict(h, S, '2026-10-10'), today: '2026-10-10', periodDays: [], showEstimate: true, includeUncertain: false });
    expect(dial.arcs.some((a) => a.kind === 'fertile')).toBe(false);
    expect(dial.ovulationDay).toBeUndefined();
  });
  it('a precise (LH) estimate reads "estimated around" with a confidence word', () => {
    const h = hist([28, 30, 29]);
    h.lh = [{ date: '2026-10-13', result: 'negative', provenance: 'manual' }, { date: '2026-10-14', result: 'positive', provenance: 'manual' }];
    const v = view(h, '2026-10-15');
    expect(v.estimate?.uncertain).toBe(false);
    expect(v.estimate?.title).toEqual({ key: 'today.ovulationTitle', params: { confidence: 'confident' } });
    expect(v.estimate?.basisKey).toBe('today.estimateBasis.lh');
  });
  it('is expanded on days with a fertile-window probability of 0.2 or more, collapsed otherwise', () => {
    expect(view(hist([28, 30, 29]), '2026-10-10').estimate?.expanded).toBe(true); // day 9, p ~0.3
    expect(view(hist([28, 30, 29]), '2026-10-02').estimate?.expanded).toBe(false); // day 1
    expect(view(hist([28, 30, 29]), '2026-10-27').estimate?.expanded).toBe(false);
  });
  it('is hidden when the flag, the user preference or teen mode says so', () => {
    expect(view(hist([28, 30, 29]), '2026-10-10', { showEstimate: false }).estimate).toBeUndefined();
  });
  it('is hidden for perimenopause without biomarkers (no calendar band)', () => {
    const s: EngineSettings = { ...S, lifeStates: [{ kind: 'perimenopause', since: '2020-01-01' }] };
    expect(view(hist([28, 30, 29]), '2026-10-10', {}, s).estimate).toBeUndefined();
  });
});

describe('flags', () => {
  it('pass through as cards with their copy keys and parameters; insight-only flags are low prominence', () => {
    const v = view(hist([24, 38, 31, 45, 27, 36]), '2026-10-10');
    expect(v.flags).toEqual([{ code: 'variability', titleKey: 'flags.variability.title', body: { key: 'flags.variability.body', params: { days: 9, range: 21 } }, extraKey: undefined, insightOnly: false }]);
  });
  it('the missed-period flag adds the test suggestion only when sex was logged', () => {
    const base = hist([28, 30, 29]);
    const p = predict({ ...base, logs: [{ date: '2026-10-05', sex: { protected: false } }] }, S, '2027-01-15');
    const v = buildToday({ prediction: p, hasCycles: true, today: '2027-01-15', showEstimate: true, todayFlow: undefined });
    const f = v.flags.find((x) => x.code === 'missed');
    expect(f?.extraKey).toBe('flags.missed.pregnancyTest');
  });
});

describe('prediction fixture sanity', () => {
  it('the engine output used above is typed Prediction', () => {
    const p: Prediction = predict(hist([28, 30, 29]), S, '2026-10-10');
    expect(p.nextPeriod?.point).toBe('2026-10-30');
  });
});
