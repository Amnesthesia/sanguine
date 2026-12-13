// The Today card and the wait/empty footer (P8-55): hides after the cross and stays hidden that day, off with the switch, none in a language without tidbits,
// teen mode and life state filter, the source sheet shows the citation.
import { cleanup, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import i18n from '@/i18n';
import { DEFAULT_PREFS, type Prefs } from '@/data/prefs';
import { migrate } from '@/data/migrate';
import { openTestDb } from '@/data/testDb';
import { TidbitCard } from './TidbitCard';
import { TidbitFooter } from './TidbitFooter';
import { loadTidbitState } from './tidbitState';
import { TIDBITS } from './tidbits';

const app = vi.hoisted(() => ({ state: {} as Record<string, unknown> }));
vi.mock('@/state/app', () => ({ useApp: (sel?: (s: unknown) => unknown) => (sel ? sel(app.state) : app.state) }));
vi.mock('react-native-svg', () => { const n = () => null; return { default: n, Path: n, Circle: n, Rect: n }; });
vi.mock('@/ui/haptics', () => ({ haptic: vi.fn(), setHapticsEnabled: vi.fn() }));

async function setup(over: { today?: string; prefs?: Partial<Prefs>; profile?: Record<string, unknown>; lifeStates?: unknown[] } = {}) {
  const db = openTestDb();
  await migrate(db);
  app.state = { db, today: over.today ?? '2026-12-13', prefs: { ...DEFAULT_PREFS, ...over.prefs }, profile: over.profile ?? {}, settings: { lifeStates: over.lifeStates ?? [], recencyLambda: 1, window: 12 } };
  return db;
}
beforeEach(async () => { await i18n.changeLanguage('en-AU'); });
afterEach(cleanup);

describe('Today card', () => {
  it('shows one tidbit with its title, evidence word and a Source button', async () => {
    await setup();
    render(<TidbitCard phase="luteal" teen={false} />);
    const text = (await screen.findByTestId('tidbit-text')).textContent ?? '';
    expect(TIDBITS.some((t) => t.text === text)).toBe(true);
    expect(screen.getByText('Did you know?')).toBeTruthy();
    expect(screen.getByTestId('tidbit-grade').textContent).toMatch(/evidence/);
    expect(screen.getByTestId('tidbit-source').getAttribute('aria-label')).toBeTruthy();
  });
  it('is the same tidbit when it renders again the same day, and is remembered as seen', async () => {
    const db = await setup();
    const first = render(<TidbitCard phase={undefined} teen={false} />);
    const a = (await screen.findByTestId('tidbit-text')).textContent;
    await waitFor(async () => expect((await loadTidbitState(db)).shown).toBeDefined());
    first.unmount();
    render(<TidbitCard phase={undefined} teen={false} />);
    expect((await screen.findByTestId('tidbit-text')).textContent).toBe(a);
    expect((await loadTidbitState(db)).seen).toHaveLength(1);
  });
  it('the cross hides it for the day and it stays hidden when Today opens again; tomorrow it is back', async () => {
    const db = await setup();
    const v = render(<TidbitCard phase={undefined} teen={false} />);
    fireEvent.click(await screen.findByTestId('tidbit-hide'));
    expect(screen.queryByTestId('tidbit-card')).toBeNull();
    await waitFor(async () => expect((await loadTidbitState(db)).hiddenOn).toBe('2026-12-13'));
    v.unmount();
    render(<TidbitCard phase={undefined} teen={false} />);
    await waitFor(async () => expect((await loadTidbitState(db)).hiddenOn).toBe('2026-12-13'));
    expect(screen.queryByTestId('tidbit-card')).toBeNull();
    cleanup();
    app.state = { ...app.state, today: '2026-12-14' };
    render(<TidbitCard phase={undefined} teen={false} />);
    expect(await screen.findByTestId('tidbit-card')).toBeTruthy();
  });
  it('is not there when the Appearance switch is off', async () => {
    await setup({ prefs: { didYouKnow: false } });
    render(<TidbitCard phase={undefined} teen={false} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('tidbit-card')).toBeNull();
  });
  it('is not there in a language without tidbits', async () => {
    await setup();
    await i18n.changeLanguage('de');
    render(<TidbitCard phase={undefined} teen={false} />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('tidbit-card')).toBeNull();
  });
  it('shows a teen only teen-safe tidbits, whatever the day', async () => {
    for (let d = 1; d <= 20; d++) {
      await setup({ today: `2026-12-${String(d).padStart(2, '0')}` });
      render(<TidbitCard phase="ovulatory" teen />);
      const text = (await screen.findByTestId('tidbit-text')).textContent;
      expect(TIDBITS.find((t) => t.text === text)?.teenSafe).toBe(true);
      cleanup();
    }
  });
  it('shows nothing a pregnancy hides', async () => {
    for (let d = 1; d <= 20; d++) {
      await setup({ today: `2026-12-${String(d).padStart(2, '0')}`, lifeStates: [{ kind: 'pregnant', since: '2026-11-01' }] });
      render(<TidbitCard phase={undefined} teen={false} />);
      const text = (await screen.findByTestId('tidbit-text')).textContent;
      expect(TIDBITS.find((t) => t.text === text)?.hideIn ?? []).not.toContain('pregnant');
      cleanup();
    }
  });
  it('Source opens a sheet with the evidence word and the citation, and Close shuts it', async () => {
    await setup();
    render(<TidbitCard phase={undefined} teen={false} />);
    fireEvent.click(await screen.findByTestId('tidbit-source'));
    expect(await screen.findByTestId('tidbit-sheet')).toBeTruthy();
    expect(screen.getByTestId('tidbit-sheet-citation').textContent?.length).toBeGreaterThan(10);
    expect(screen.getByTestId('tidbit-sheet-grade').textContent).toMatch(/evidence/);
    fireEvent.click(screen.getByTestId('tidbit-sheet-close'));
    expect(screen.queryByTestId('tidbit-sheet')).toBeNull();
  });
});

describe('footer under a wait or on an empty screen', () => {
  it('shows a tidbit with its source, and nothing when the switch is off', async () => {
    await setup();
    const v = render(<TidbitFooter salt="backup" />);
    expect(await screen.findByTestId('tidbit-backup')).toBeTruthy();
    expect(screen.getByTestId('tidbit-backup').textContent).toContain('Did you know?');
    v.unmount();
    await setup({ prefs: { didYouKnow: false } });
    render(<TidbitFooter salt="backup" />);
    await new Promise((r) => setTimeout(r, 30));
    expect(screen.queryByTestId('tidbit-backup')).toBeNull();
  });
  it('teenSafeOnly (onboarding, age not known yet) shows only teen-safe tidbits', async () => {
    await setup();
    render(<TidbitFooter salt="onboarding" teenSafeOnly />);
    const el = await screen.findByTestId('tidbit-onboarding');
    const shown = TIDBITS.filter((t) => el.textContent?.includes(t.text));
    expect(shown).toHaveLength(1);
    expect(shown[0]?.teenSafe).toBe(true);
  });
  it('writes nothing: it reads what Today has seen', async () => {
    const db = await setup();
    render(<TidbitFooter salt="health" />);
    await screen.findByTestId('tidbit-health');
    expect(await loadTidbitState(db)).toEqual({ seen: [] });
  });
});
