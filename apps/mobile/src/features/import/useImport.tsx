// The import run shared by Settings > Privacy and the Import from Clue guide: pick, ask for a password if the file needs one, import,
// switch on the symptoms the file used, and say what happened. One place, so both screens show the same result.
import { useState } from 'react';
import { useTranslation } from 'react-i18next';
import { ZipUnsupported } from '@/data/adapters/zipCrypto';
import { pickAndImport } from '@/services/exportImport';
import { useApp } from '@/state/app';
import { importParts, newSymptoms, type ImportParts } from './importMessage';
import { usePasswordPrompt } from './PasswordSheet';
import { haptic } from '@/ui/haptics';
import { useProgress } from '@/ui/useProgress';

export type ImportOutcome = { kind: 'done'; parts: ImportParts } | { kind: 'failed'; text: string } | { kind: 'cannotOpen' };

export function useImport() {
  const { t } = useTranslation();
  const { db, store, prefs, updatePrefs, refresh } = useApp();
  const [busy, setBusy] = useState(false);
  const [outcome, setOutcome] = useState<ImportOutcome | undefined>();
  const pw = usePasswordPrompt();
  const progress = useProgress();

  async function start() {
    if (busy || !db || !store) return;
    setBusy(true);
    setOutcome(undefined);
    progress.reset();
    try {
      const r = await pickAndImport(db, store, { askPassword: pw.ask, onProgress: progress.report });
      if (r.kind === 'cancelled') { progress.reset(); return; }
      await refresh();
      const on = newSymptoms(r, prefs.symptoms);
      if (on.length > 0) await updatePrefs({ symptoms: [...new Set([...prefs.symptoms, ...on])] });
      setOutcome({ kind: 'done', parts: importParts(t, r, on) });
      progress.finish();
      haptic('success');
    } catch (e) {
      progress.reset();
      haptic('warn');
      // the message never carries the password: errors come from the zip reader, which does not include it
      setOutcome(e instanceof ZipUnsupported ? { kind: 'cannotOpen' } : { kind: 'failed', text: `${t('settings.privacy.importFailed')} ${(e as Error).message}` });
    } finally {
      pw.close();
      setBusy(false);
    }
  }
  return { start, busy, outcome, progress: progress.state, complete: progress.complete, reset: () => { setOutcome(undefined); progress.reset(); }, sheet: pw.sheet, ready: Boolean(db && store) };
}
