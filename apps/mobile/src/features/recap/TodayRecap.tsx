// Today's recap slot (P8-49): the latest closed cycle's recap for a few days after the new period starts, until she dismisses it (stored per cycle).
import type { CycleRecord } from '@sanguine/engine';
import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { getSetting, setSetting } from '@/data/settings';
import { useApp } from '@/state/app';
import { RecapCard } from './RecapCard';
import { recapTarget } from './recapModel';

export const RECAP_DISMISSED = 'recapDismissed';

export function TodayRecap({ records }: { records: readonly CycleRecord[] }) {
  const { db, today } = useApp();
  const router = useRouter();
  const [dismissed, setDismissed] = useState<string[] | undefined>();
  useEffect(() => { if (db) void getSetting<string[]>(db, RECAP_DISMISSED, []).then(setDismissed); }, [db]);
  const cycle = dismissed ? recapTarget(records, today, dismissed) : undefined;
  if (!cycle) return null;
  const dismiss = () => {
    const next = [...(dismissed ?? []), cycle.id];
    setDismissed(next);
    if (db) void setSetting(db, RECAP_DISMISSED, next);
  };
  return <RecapCard cycle={cycle} records={records} onDismiss={dismiss} onOpen={() => router.push({ pathname: '/cycle/[id]', params: { id: cycle.id } })} />;
}
