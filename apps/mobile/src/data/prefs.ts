// User preferences (PLAN.md §8.2: appearance, tracking options, notifications). Defaults are the most private option (§8.1 rule 6).
import { isTeenOn } from './age';
import symptomCatalog from '../../../../copy/symptoms.json';
import type { HealthType } from '@sanguine/health-adapter';
import type { Database } from './database';
import type { HealthWindow } from './healthSync';
import { ADDED_RULES_V2, DEFAULT_RULES, MAX_RULES, type ReminderRule, RULES_VERSION } from '@/features/notifications/plan';
import { getSetting, setSetting } from './settings';

export type ThemePref = 'system' | 'light' | 'dark';

export interface Prefs {
  theme: ThemePref;
  /** Symptom codes shown in the log sheet, in catalogue order (default: the 8 default-visible codes). */
  symptoms: string[];
  /** Order of those symptoms in the log sheet (P8-57): most logged in the last 90 days first, or the catalogue order. */
  symptomOrder: 'used' | 'fixed';
  tempUnit: 'C' | 'F';
  tempSource: 'oral' | 'vaginal' | 'wrist' | 'finger' | 'other';
  sexLogging: boolean;
  /** User override of the ovulation estimate card; teen mode forces it off until unlocked. */
  showOvulationEstimate: boolean;
  /** Haptic feedback on selections, saves and removals (P8-54): on by default; the phone's own setting still applies. */
  haptics: boolean;
  /** The "Did you know?" card on Today and the tidbit under waits and on empty screens (P8-55): on by default. */
  didYouKnow: boolean;
  /** Cycle-day numbers on the calendar (D-114). */
  calendarCycleDay: boolean;
  /** In-app opt-in for wide ovulation and fertile estimates (D-115). */
  showUncertainEstimates: boolean;
  teenUnlockEstimate: boolean;
  /** Today's look-back symptom note (D-087). */
  symptomNote: boolean;
  /** Food, movement and supplement notes on Today and the day screen (P8-18, D-107). */
  cycleGuidance: boolean;
  /** Local reminders (D-090): on by default with the owner's three rules and the late-period reminder; text discreet unless `descriptive`. */
  notifications: { enabled: boolean; late: boolean; descriptive: boolean; rules: ReminderRule[]; /** D-164: which set of added default rules this list has had */ rulesVersion?: number };
  appLock: boolean;
  /** Widgets show the headline text only when on (PLAN.md §8.8): off = the ring and the day count. */
  widgetDetails: boolean;
  /** The home-screen icon and name are "Notes" (PLAN.md §8.8). */
  discreetIcon: boolean;
  /** Screenshots and the recent-apps thumbnail are blocked (PLAN.md §8.8). Off by default during the beta (D-105); on again at launch. */
  screenProtection: boolean;
  /** Health types the user switched on (PLAN.md §7.5: none until they ask), and how far back the first import reads. */
  healthTypes: HealthType[];
  healthWindow: HealthWindow;
  /** Automatic encrypted copy in the user's own iCloud Drive or Google Drive (PLAN.md §6.3, D-061): off until they ask. */
  cloudBackup: boolean;
}

export const DEFAULT_SYMPTOMS: string[] = symptomCatalog.symptoms.filter((s) => s.defaultVisible).map((s) => s.code);

export const DEFAULT_PREFS: Prefs = {
  theme: 'system',
  symptoms: DEFAULT_SYMPTOMS,
  symptomOrder: 'used',
  tempUnit: 'C',
  tempSource: 'oral',
  sexLogging: false,
  showOvulationEstimate: true,
  haptics: true,
  didYouKnow: true,
  calendarCycleDay: true,
  showUncertainEstimates: false,
  teenUnlockEstimate: false,
  symptomNote: true,
  cycleGuidance: true,
  notifications: { enabled: true, late: true, descriptive: false, rules: DEFAULT_RULES, rulesVersion: RULES_VERSION }, // owner, D-090 (was off, D-037), D-164
  appLock: false, // off until turned on in Settings, Privacy and data (owner, D-073)
  widgetDetails: false,
  discreetIcon: false,
  screenProtection: false, // beta only, so testers can send screenshots (owner, D-105); set back to true before the public launch (BACKLOG P5-6)
  healthTypes: [],
  healthWindow: '2y',
  cloudBackup: false,
};

export async function loadPrefs(db: Database): Promise<Prefs> {
  const saved = await getSetting<Partial<Prefs>>(db, 'prefs', {});
  // before D-090 the one switch was `period`; a phone that saved it keeps its choice for the new master switch
  const n = (saved.notifications ?? {}) as Partial<Prefs['notifications']> & { period?: boolean };
  const { period, ...rest } = n;
  const notifications = { ...DEFAULT_PREFS.notifications, ...rest, ...(rest.enabled === undefined && period !== undefined ? { enabled: period } : {}) };
  // a saved list without a version predates D-164; with no saved list the defaults (already current) apply
  return { ...DEFAULT_PREFS, ...saved, notifications: withAddedRules({ ...notifications, rulesVersion: rest.rules ? rest.rulesVersion : RULES_VERSION }) };
}

/** D-164: a saved rule list gets the rules added since it was saved, once: one the user already has (same event and days) is not added twice,
 *  and the list stays within MAX_RULES. A rule she later removes stays removed, because the version is then current. */
export function withAddedRules(n: Prefs['notifications']): Prefs['notifications'] {
  if ((n.rulesVersion ?? 1) >= RULES_VERSION) return n;
  const rules = [...n.rules];
  for (const r of ADDED_RULES_V2) {
    if (rules.length >= MAX_RULES) break;
    if (!rules.some((x) => x.event === r.event && x.days === r.days)) rules.push(r);
  }
  return { ...n, rules, rulesVersion: RULES_VERSION };
}
export async function savePrefs(db: Database, p: Prefs): Promise<void> {
  await setSetting(db, 'prefs', p);
}

/** Teen mode (age 13-17): fertility estimate card and sexual-activity logging are off by default (PLAN.md §8.6). Exact when a date of birth is stored (D-055). */
export const isTeen = isTeenOn;
export function effectivePrefs(p: Prefs, profile: { birthDate?: string | undefined; birthYear?: number | undefined }, today: string): { showOvulationEstimate: boolean; showUncertainEstimates: boolean; sexLogging: boolean; teen: boolean; fertilityTools: boolean } {
  const teen = isTeen(profile, today);
  const showOvulationEstimate = p.showOvulationEstimate && (!teen || p.teenUnlockEstimate);
  return {
    teen,
    /** Ovulation tests, cervical mucus and position, ovulation inferences: off under 18 until unlocked (PLAN.md §8.6); an adult who hides the estimate card still keeps them. */
    fertilityTools: !teen || p.teenUnlockEstimate,
    showOvulationEstimate,
    /** Drawing uncertain ranges needs the estimate itself to be showable, and never in teen mode, even unlocked (ER-58, D-124: the switch is
     *  hidden for every teen): a stored true never survives the teen gate or an adult hiding the estimate. */
    showUncertainEstimates: p.showUncertainEstimates && showOvulationEstimate && !teen,
    sexLogging: p.sexLogging,
  };
}
