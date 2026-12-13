import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { getConsent } from '@/data/consent';
import { useTranslation } from 'react-i18next';
import { Alert, Platform, View } from 'react-native';
import Svg, { Path, Rect } from 'react-native-svg';
import { importText } from '@/features/import/importMessage';
import { useImport } from '@/features/import/useImport';
import { shareExport } from '@/services/exportImport';
import { deviceHasLock } from '@/services/lockAuth';
import { discreetIconSupported, setDiscreetIcon } from '@/services/discreet';
import { useApp } from '@/state/app';
import { useTheme } from '@/theme';
import { Card } from '@/ui/Card';
import { CautionPanel } from '@/ui/CautionPanel';
import { TidbitFooter } from '@/features/tidbits/TidbitFooter';
import { haptic } from '@/ui/haptics';
import { StageProgress } from '@/ui/Progress';
import { useProgress } from '@/ui/useProgress';
import { Group, SettingsRow, SwitchRow } from '@/ui/SettingsRow';
import { SubScreen } from '@/ui/SubScreen';
import { Text } from '@/ui/Text';

/** The small drawings of the frame: the lock beside the intro, an arrow out of a tray (share) on the export row and into a tray on the import row, the leaf on the discreet icon row. */
function Glyph({ name }: { name: 'lock' | 'import' | 'export' | 'leaf' }) {
  const t = useTheme();
  const line = { fill: 'none', strokeWidth: 1.7, strokeLinecap: 'round', strokeLinejoin: 'round' } as const;
  const hidden = { accessibilityElementsHidden: true, importantForAccessibility: 'no-hide-descendants' } as const;
  if (name === 'lock') return <Svg width={22} height={22} viewBox="0 0 22 22" {...hidden}><Rect x={4} y={9.5} width={14} height={10} rx={3} stroke={t.c.accent} {...line} /><Path d="M7.5 9.5V7A3.5 3.5 0 0 1 14.5 7V9.5" stroke={t.c.accent} {...line} /></Svg>;
  if (name === 'leaf') return <Svg width={18} height={18} viewBox="0 0 18 18" {...hidden}><Path d="M3 15C3 8 7.5 3.5 15 3C15 10 11 14.5 4.5 14.5M3 15L9.5 8.5" stroke={t.c.fertile} {...line} /></Svg>;
  return <Svg width={20} height={20} viewBox="0 0 20 20" {...hidden}><Path d={name === 'import' ? 'M10 2.5V12.5M6.5 9L10 12.5L13.5 9M3 13V16A1.5 1.5 0 0 0 4.5 17.5H15.5A1.5 1.5 0 0 0 17 16V13' : 'M10 12.5V2.5M6.5 6L10 2.5L13.5 6M5 9H4.5A1.5 1.5 0 0 0 3 10.5V16A1.5 1.5 0 0 0 4.5 17.5H15.5A1.5 1.5 0 0 0 17 16V10.5A1.5 1.5 0 0 0 15.5 9H15'} stroke={t.c.textSecondary} {...line} /></Svg>;
}

export default function PrivacyScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { db, store, prefs, updatePrefs, deleteEverything } = useApp();
  const imp = useImport();
  const exportProgress = useProgress();
  /** What the last export left to say: ready or an error. The import's own result is `imp.outcome`; either stays until the next action (a panel, not a toast). */
  const [msg, setMsg] = useState<string | undefined>();
  /** The refusal from the App lock switch, shown right under the switches she tapped (the panel above may be off-screen). */
  const [lockMsg, setLockMsg] = useState<string | undefined>();
  const [busy, setBusy] = useState<'export' | undefined>();
  const [consentAt, setConsentAt] = useState<string | null>(null);
  useEffect(() => { if (db) void getConsent(db).then((c) => setConsentAt(c?.at ?? null)); }, [db]);

  async function run(what: 'export', fn: () => Promise<string | undefined>) {
    if (busy) return;
    setBusy(what);
    setMsg(undefined);
    imp.reset();
    exportProgress.reset();
    try { setMsg(await fn()); exportProgress.finish(); haptic('success'); } catch (e) { exportProgress.reset(); haptic('warn'); setMsg(`${t('settings.privacy.exportFailed')} ${(e as Error).message}`); } finally { setBusy(undefined); }
  }
  // Saved first: on Android the switch closes the app, so nothing after it is guaranteed to run. Reverted if it fails.
  async function switchIcon(on: boolean) {
    await updatePrefs({ discreetIcon: on });
    if ((await setDiscreetIcon(on).catch(() => !on)) !== on) await updatePrefs({ discreetIcon: !on });
  }
  const discreetOk = discreetIconSupported();
  const confirmDelete = () => Alert.alert(t('settings.privacy.deleteConfirmTitle'), t('settings.privacy.deleteConfirmBody'), [
    { text: t('common.cancel'), style: 'cancel' },
    { text: t('settings.privacy.deleteConfirmAction'), style: 'destructive', onPress: () => void deleteEverything().then(() => router.replace('/')) },
  ]);
  const startImport = () => { setMsg(undefined); exportProgress.reset(); void imp.start(); };
  const o = imp.outcome;
  const shown = msg ?? (o?.kind === 'done' ? importText(t, o.parts) : o?.kind === 'failed' ? o.text : o?.kind === 'cannotOpen' ? `${t('settings.importClue.cannotOpen.title')}. ${t('settings.importClue.cannotOpen.body')}` : undefined);
  const busyAny = busy !== undefined || imp.busy;
  // the wait she started, with its stage: an export or an import (P8-56)
  const shownProgress = imp.progress ?? exportProgress.state;
  const shownComplete = imp.progress ? imp.complete : exportProgress.complete;
  return (
    <SubScreen testID="screen-privacy" title={t('settings.privacy.title')}>
      <Card style={{ flexDirection: 'row', gap: 12, alignItems: 'flex-start' }}>
        <Glyph name="lock" />
        <Text style={{ flex: 1 }}>{t('settings.privacy.intro')}</Text>
      </Card>
      {shownProgress ? <Card><StageProgress testID="privacy-progress" state={shownProgress} complete={shownComplete} footer={<TidbitFooter salt="privacy" />} /></Card> : null}
      {shown ? <View testID="privacy-message" accessibilityLiveRegion="polite"><CautionPanel>{shown}</CautionPanel></View> : null}
      <Group>
        <SettingsRow testID="privacy-export" title={t('settings.privacy.export')} description={busy === 'export' ? t('settings.privacy.exportBusy') : t('settings.privacy.exportDesc')} disabled={busyAny} right={<Glyph name="export" />} onPress={() => db && store && void run('export', async () => { await shareExport(db, store, exportProgress.report); return t('settings.privacy.exportDone'); })} />
        <SettingsRow testID="privacy-import" title={t('settings.privacy.import')} description={t('settings.privacy.importDesc')} disabled={busyAny} right={<Glyph name="import" />} onPress={startImport} />
        <SettingsRow testID="privacy-import-clue" title={t('settings.importClue.row')} description={t('settings.importClue.rowDesc')} onPress={() => router.push('/settings/import-clue' as never)} last />
      </Group>
      <Group>
        <SettingsRow testID="privacy-report" title={t('report.screenTitle')} description={t('report.rowDesc')} onPress={() => router.push('/settings/report' as never)} />
        <SettingsRow testID="privacy-calendar" title={t('settings.calendar.title')} description={t('settings.calendar.rowDesc')} onPress={() => router.push('/settings/calendar' as never)} />
        <SettingsRow testID="privacy-backup" title={t('settings.privacy.backup')} description={t('settings.privacy.backupDesc')} onPress={() => router.push('/settings/backup' as never)} last />
      </Group>
      <Group>
        <SwitchRow testID="privacy-lock" title={t('settings.privacy.appLock')} description={t('settings.privacy.appLockDesc')} value={prefs.appLock} onChange={(v) => void (async () => { if (v && !(await deviceHasLock())) { setLockMsg(t('settings.privacy.appLockOnly')); return; } setLockMsg(undefined); await updatePrefs({ appLock: v }); })()} />
        <SwitchRow
          testID="privacy-icon" leadingIcon={<Glyph name="leaf" />} title={t('settings.privacy.discreetIcon')} disabled={!discreetOk}
          description={discreetOk ? t(Platform.OS === 'android' ? 'settings.privacy.discreetIconDescAndroid' : 'settings.privacy.discreetIconDesc') : t('settings.privacy.discreetIconUnavailable')}
          value={prefs.discreetIcon} onChange={(v) => void switchIcon(v)} />
        <SwitchRow testID="privacy-protect" title={t('settings.privacy.screenProtection')} description={t('settings.privacy.screenProtectionDesc')} value={prefs.screenProtection} onChange={(v) => void updatePrefs({ screenProtection: v })} last />
      </Group>
      {lockMsg ? <View testID="privacy-lock-message" accessibilityLiveRegion="polite"><CautionPanel>{lockMsg}</CautionPanel></View> : null}
      <Group>
        <SettingsRow testID="privacy-consent" title={t('settings.privacy.consentTitle')} description={consentAt ? t('settings.privacy.consentGiven', { date: consentAt.slice(0, 10) }) : t('settings.privacy.consentNone')} last />
      </Group>
      <Group>
        <SettingsRow testID="privacy-delete" title={t('settings.privacy.deleteAll')} destructive onPress={confirmDelete} last />
      </Group>
      {imp.sheet}
    </SubScreen>
  );
}
