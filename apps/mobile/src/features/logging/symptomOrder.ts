// The log sheet's symptom order (P8-57): the symptoms she chose to show, most logged in the last 90 days first, ties in catalogue order.
// Display order only: a symptom's count never reaches the engine (symptoms never change a prediction).
import { addDays, type ISODate } from '@sanguine/engine';
import type { Database } from '@/data/database';

export const SYMPTOM_WINDOW_DAYS = 90;

/** `visible` is in catalogue order; the sort is stable, so equal counts keep that order. */
export function symptomOrder(visible: readonly string[], counts: Readonly<Record<string, number>>): string[] {
  return [...visible].sort((a, b) => (counts[b] ?? 0) - (counts[a] ?? 0));
}

/** Days each symptom was logged in the 90 days up to and including `today`. */
export async function symptomCounts(db: Database, today: ISODate): Promise<Record<string, number>> {
  const rows = await db.all<{ symptoms: string }>('SELECT symptoms FROM daily_log WHERE day > ? AND day <= ?', [addDays(today, -SYMPTOM_WINDOW_DAYS), today]);
  const counts: Record<string, number> = {};
  for (const r of rows) for (const s of JSON.parse(r.symptoms) as Array<{ code: string }>) counts[s.code] = (counts[s.code] ?? 0) + 1;
  return counts;
}
