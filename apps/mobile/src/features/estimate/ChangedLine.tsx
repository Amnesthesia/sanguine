// "Changed 14 Dec: a cycle closed at 31 days." under the next-period card for a week after a change (P8-47): the answer for a change that came while
// she was not looking (a Health sync, an import, the other phone). It says nothing about ovulation where ovulation is not shown.
import { diffDays, type ISODate } from '@sanguine/engine';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { getSetting } from '@/data/settings';
import { useApp } from '@/state/app';
import { formatDay } from '@/ui/format';
import { Text } from '@/ui/Text';
import { CHANGE_LINE_DAYS, ESTIMATE_CHANGE, reasonText, type StoredChange, whatText } from './changeNote';

/** The stored change if it is still worth a line today and may be shown (pure, for the tests). */
export function visibleChange(c: StoredChange | null | undefined, today: ISODate, showOvulation: boolean): StoredChange | undefined {
  if (!c || diffDays(today, c.at) >= CHANGE_LINE_DAYS || diffDays(today, c.at) < 0) return undefined;
  if (!showOvulation && (c.what === 'ovulation' || c.reason.code === 'ovulation')) return undefined;
  return c;
}

export function ChangedLine({ showOvulation }: { showOvulation: boolean }) {
  const { t } = useTranslation();
  const { db, today, version } = useApp();
  const [stored, setStored] = useState<StoredChange | null>(null);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` re-reads after every recompute
  useEffect(() => { if (db) void getSetting<StoredChange | null>(db, ESTIMATE_CHANGE, null).then(setStored); }, [db, version]);
  const c = visibleChange(stored, today, showOvulation);
  if (!c) return null;
  const params = { date: formatDay(c.at), reason: reasonText(c.reason) };
  return (
    <Text variant="caption" color="textSecondary" testID="estimate-changed" accessibilityLabel={t('estimateChange.lineA11y', { ...params, what: whatText(c) })}>
      {t('estimateChange.line', params)}
    </Text>
  );
}
