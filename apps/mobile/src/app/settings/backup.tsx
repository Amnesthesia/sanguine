// Encrypted backup (PLAN.md §6.3): passphrase + device secret. The recovery code is shown once, before the file leaves the phone.
import { BackupError, openBackup, recoveryWordsToSecret, secretToRecoveryWords as recoveryCodeFor } from '@sanguine/crypto';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { TextInput, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { createBackup } from '@/data/backup';
import { importBundle } from '@/data/exportImport';
import { deviceClock, todayLocal } from '@/services/clock';
import { getDeviceSecret, getOrCreateDeviceSecret, setDeviceSecret } from '@/services/secrets';
import { pickBackupBytes as pickAndRestoreBytes } from '@/services/backup';
import { backupCrypto, nativeArgon2 } from '@/services/argon2';
import { BACKUP_NAME, BACKUP_PREV, type CloudStore, cloudServiceName, disableAutoBackup, enableAutoBackup, getCloudStore, uploadCloudIfDue } from '@/services/cloud';
import { getSetting, setSetting } from '@/data/settings';
import { restoreBackup } from '@/data/backup';
import { SwitchRow, Group } from '@/ui/SettingsRow';
import { shareFile } from '@/services/shareFile';
import { NoCapture } from '@/features/lock/ScreenProtection';
import { useApp } from '@/state/app';
import { useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { Card } from '@/ui/Card';
import { CautionPanel } from '@/ui/CautionPanel';
import { TidbitFooter } from '@/features/tidbits/TidbitFooter';
import { haptic } from '@/ui/haptics';
import { StageProgress } from '@/ui/Progress';
import { useProgress } from '@/ui/useProgress';
import { Segmented } from '@/ui/Segmented';
import { SubScreen } from '@/ui/SubScreen';
import { Text } from '@/ui/Text';
import { showToast } from '@/ui/Toast';

const MIN_PASSPHRASE = 8;

/** A masked field as the backup frames draw it: white with a hairline ring, 18 pt corners, the label small and secondary above it (the shared TextField is the grey pill of the onboarding frames).
 *  ponytail: local until ui/TextField gets a surface tone; then delete this and pass the tone. */
function TextField({ label, value, onChangeText, testID, helper }: { label: string; value: string; onChangeText: (s: string) => void; testID: string; helper?: string }) {
  const t = useTheme();
  return (
    <View style={{ gap: 6 }}>
      <Text variant="caption" color="textSecondary" style={{ marginHorizontal: 4, fontSize: 13, lineHeight: 18, fontWeight: '400', letterSpacing: 0 }}>{label}</Text>
      <TextInput
        testID={testID} accessibilityLabel={label} accessibilityHint={helper} value={value} onChangeText={onChangeText}
        secureTextEntry autoCorrect={false} autoCapitalize="none" spellCheck={false} textContentType="none" importantForAutofill="no"
        placeholderTextColor={t.c.textSecondary}
        style={{ minHeight: 52, borderRadius: 18, paddingHorizontal: 16, fontSize: 17, color: t.c.textPrimary, backgroundColor: t.cardBg, borderWidth: 1, borderColor: t.hairline }}
      />
      {helper ? <Text variant="bodySmall" color="textSecondary">{helper}</Text> : null}
    </View>
  );
}

/** The shield on the primary button (frame Settings-Backup). */
function Shield() {
  const t = useTheme();
  return <Svg width={18} height={18} viewBox="0 0 18 18"><Path d="M9 1.8L15 4.2V8.6C15 12.2 12.5 15 9 16.2C5.5 15 3 12.2 3 8.6V4.2Z" fill="none" stroke={t.c.onAccent} strokeWidth={1.7} strokeLinejoin="round" /></Svg>;
}

export default function BackupScreen() {
  const { t } = useTranslation();
  const { db, store, refresh, prefs, updatePrefs } = useApp();
  const [cloud, setCloud] = useState<CloudStore | null>(null);
  const [lastUpload, setLastUpload] = useState<string | null>(null);
  const [mode, setMode] = useState<'create' | 'restore'>('create');
  const [pass, setPass] = useState('');
  const [pass2, setPass2] = useState('');
  const [code, setCode] = useState('');
  /** A copy made by another phone is in the cloud: ask for that phone's recovery code to link this one (P8-7). */
  const [link, setLink] = useState(false);
  const [pct, setPct] = useState<number | undefined>();
  const progress = useProgress();
  /** What went wrong, needs doing, or what a finished action produced (backup ready, uploaded, records imported): one panel that stays until the next action, so she can read it. */
  const [msg, setMsg] = useState<string | undefined>();
  const [pending, setPending] = useState<{ words: string; next: () => Promise<void> } | undefined>();
  const service = cloud ? cloudServiceName(cloud) : '';
  /** The message for a finished cloud upload: the result, a wait for Wi-Fi or a problem, all in the panel. */
  const afterUpload = (status: 'uploaded' | 'conflict' | 'skipped' | 'failed') => status === 'uploaded' ? setMsg(t('settings.privacy.cloud.uploaded', { service })) : status === 'skipped' ? setMsg(t('settings.privacy.cloud.waitingWifi')) : setMsg(t(status === 'conflict' ? 'settings.privacy.cloud.otherPhone' : 'settings.privacy.cloud.failed', { service }));
  useEffect(() => { void getCloudStore().then(setCloud); }, []);
  const reloadLast = () => { if (db) void getSetting<string | null>(db, 'cloud.lastUploadAt', null).then(setLastUpload); };
  useEffect(reloadLast, [db]);
  // a background pass found another phone's copy it cannot open (P8-7): say so here and offer the link field
  // biome-ignore lint/correctness/useExhaustiveDependencies: once per open; `service` is derived from `cloud`
  useEffect(() => { if (db && cloud) void getSetting(db, 'cloud.conflict', false).then((c) => { if (c) { setLink(true); setMsg(t('settings.privacy.cloud.otherPhone', { service })); } }); }, [db, cloud]);

  async function create() {
    if (!db || !store) return;
    if (pass.length < MIN_PASSPHRASE) return setMsg(t('settings.privacy.passphraseTooShort'));
    if (pass !== pass2) return setMsg(t('settings.privacy.passphraseMismatch'));
    setMsg(undefined);
    setPct(0);
    progress.reset();
    try {
      const started = Date.now();
      const { secret, created } = await getOrCreateDeviceSecret();
      const bytes = await createBackup(db, store, { passphrase: pass, deviceSecret: secret, clock: deviceClock, ...backupCrypto(), onProgress: (f) => setPct(Math.round(f * 100)), onStage: progress.report });
      if (__DEV__) console.log(`[backup] sealed ${bytes.length} bytes in ${Date.now() - started} ms`);
      const share = async () => { progress.report('sharing'); await shareFile(bytes, `sanguine-backup-${todayLocal()}.sgb`, 'application/octet-stream'); progress.finish(); haptic('success'); setMsg(t('settings.privacy.backupReady')); };
      // the code is shown until the person has confirmed they saved it, even if they left this screen the first time
      if (created || !(await getSetting(db, 'recoveryShown', false))) setPending({ words: recoveryCodeFor(secret), next: share });
      else await share();
    } catch (e) { progress.reset(); haptic('warn'); setMsg((e as Error).message); } finally { setPct(undefined); setPass(''); setPass2(''); }
  }
  async function restoreWith(getBytes: () => Promise<Uint8Array | null>, fromCloud = false) {
    if (!db || !store) return;
    setMsg(undefined);
    progress.reset();
    try {
      let secret = await getDeviceSecret();
      if (code.trim()) {
        const fromCode = recoveryWordsToSecret(code);
        if (!fromCode) return setMsg(t('settings.privacy.restoreBadCode'));
        secret = fromCode;
      }
      if (!secret) return setMsg(t('settings.privacy.restoreNeedCode'));
      setPct(0);
      const bytes = await getBytes();
      if (!bytes) return fromCloud ? setMsg(t('settings.privacy.cloud.none', { service })) : undefined;
      const r = await restoreBackup(db, store, bytes, pass, secret, (f) => setPct(Math.round(f * 100)), nativeArgon2() ?? undefined, progress.report);
      await refresh();
      progress.finish();
      haptic('success');
      setMsg(t('settings.privacy.importDone', { n: r.imported }));
    } catch (e) {
      progress.reset();
      haptic('warn');
      setMsg(e instanceof BackupError && e.code === 'auth' ? t('settings.privacy.restoreWrongPassphrase') : (e as Error).message);
    } finally { setPct(undefined); setPass(''); setCode(''); }
  }
  const restore = () => restoreWith(pickAndRestoreBytes);
  const restoreFromCloud = () => restoreWith(async () => (cloud ? cloud.get(BACKUP_NAME) : null), true);

  /** Turns the automatic copy on or off. On needs the passphrase once (the slow key derivation runs here, not at every upload). */
  async function toggleCloud(on: boolean) {
    if (!db || !store || !cloud) return;
    setMsg(undefined);
    if (!on) {
      await disableAutoBackup();
      await updatePrefs({ cloudBackup: false });
      // a toast: she just flipped the switch and sees it off; nothing here needs reading twice
      return showToast(t('settings.privacy.cloud.off', { service }));
    }
    if (pass.length < MIN_PASSPHRASE) return setMsg(t('settings.privacy.cloud.needPass'));
    // linking a second phone (P8-7, D-083): the first phone's recovery code makes this phone use the same device secret
    const linking = link && code.trim() !== '' ? recoveryWordsToSecret(code) : undefined;
    if (linking === null) return setMsg(t('settings.privacy.restoreBadCode'));
    const enable = async (secret: Uint8Array) => {
      try {
        setPct(0);
        progress.reset();
        if ((await enableAutoBackup(pass, secret, (f) => { setPct(Math.round(f * 100)); progress.report('deriving', Math.round(f * 100), 100); })) === 'otherPhone') {
          setLink(true);
          return setMsg(t(linking ? 'settings.privacy.cloud.linkFailed' : 'settings.privacy.cloud.otherPhone', { service }));
        }
        if (linking) { await setDeviceSecret(linking); await setSetting(db, 'recoveryShown', true); setLink(false); }
        await updatePrefs({ cloudBackup: true });
        progress.report('uploading');
        const r = await uploadCloudIfDue(db, store, true);
        if (r.merged > 0) await refresh();
        if (r.status === 'conflict') setLink(true);
        afterUpload(r.status);
        reloadLast();
        progress.finish();
      } catch (e) { progress.reset(); setMsg((e as Error).message); } finally { setPct(undefined); setPass(''); setPass2(''); setCode(''); }
    };
    if (linking) return enable(linking);
    const { secret, created } = await getOrCreateDeviceSecret();
    if (created || !(await getSetting(db, 'recoveryShown', false))) setPending({ words: recoveryCodeFor(secret), next: () => enable(secret) });
    else await enable(secret);
  }
  async function uploadNow() {
    if (!db || !store || !cloud) return;
    if (pass.length < MIN_PASSPHRASE) return setMsg(t('settings.privacy.cloud.needPass'));
    setMsg(undefined);
    progress.reset();
    try {
      setPct(0);
      if (prefs.cloudBackup) {
        // the automatic copy is on: the same merge-then-upload as the automatic pass, without the hourly wait (P8-7)
        progress.report('uploading');
        const r = await uploadCloudIfDue(db, store, true, true);
        if (r.merged > 0) await refresh();
        if (r.status === 'conflict') setLink(true);
        afterUpload(r.status);
        progress.finish();
        return reloadLast();
      }
      const { secret } = await getOrCreateDeviceSecret();
      const previous = await cloud.get(BACKUP_NAME);
      if (previous) {
        // never overwrite a copy this phone cannot read: it may hold another phone's entries; merge it when it opens
        let zip: Uint8Array;
        try { zip = await openBackup(previous, pass, secret, undefined, nativeArgon2() ?? undefined); } catch (e) {
          if (e instanceof BackupError && e.code === 'auth') { setLink(true); return setMsg(t('settings.privacy.cloud.otherPhone', { service })); }
          throw e;
        }
        if ((await importBundle(db, store, zip)).imported > 0) await refresh();
      }
      const bytes = await createBackup(db, store, { passphrase: pass, deviceSecret: secret, clock: deviceClock, ...backupCrypto(), onProgress: (f) => setPct(Math.round(f * 100)), onStage: progress.report });
      progress.report('uploading');
      if (previous) await cloud.put(BACKUP_PREV, previous);
      await cloud.put(BACKUP_NAME, bytes);
      await setSetting(db, 'cloud.lastUploadAt', new Date().toISOString());
      setMsg(t('settings.privacy.cloud.uploaded', { service }));
      progress.finish();
      haptic('success');
      reloadLast();
    } catch { progress.reset(); haptic('warn'); setMsg(t('settings.privacy.cloud.failed', { service })); } finally { setPct(undefined); setPass(''); setPass2(''); }
  }

  if (pending) {
    return (
      <SubScreen testID="screen-recovery" title={t('settings.privacy.recoveryCode.title')}>
        <NoCapture />
        <Card testID="recovery-words">
          <Text variant="heading" accessibilityRole="header">{t('settings.privacy.recoveryCode.words')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 6 }}>
            {/* biome-ignore lint/suspicious/noArrayIndexKey: words can repeat; the position is the identity */}
            {pending.words.split(' ').map((w, i) => <Text key={`${i}-${w}`} variant="body" tabular style={{ width: '45%' }}>{`${i + 1}. ${w}`}</Text>)}
          </View>
        </Card>
        <Text variant="bodySmall" color="textSecondary">{t('settings.privacy.recoveryCode.body')}</Text>
        <Button testID="recovery-saved" label={t('settings.privacy.recoveryCode.saved')} onPress={() => void (async () => {
          const p = pending;
          setPending(undefined);
          if (db) await setSetting(db, 'recoveryShown', true);
          await p.next();
        })()} />
      </SubScreen>
    );
  }
  return (
    <SubScreen testID="screen-backup" title={t('settings.privacy.backup')} below={<Segmented inGlass testIDPrefix="backup-mode" value={mode} onChange={(m) => { setMode(m); setMsg(undefined); }} options={[{ value: 'create', label: t('settings.privacy.backupModeCreate') }, { value: 'restore', label: t('settings.privacy.backupRestore') }]} />}>
      <Text variant="bodySmall" color="textSecondary" style={{ marginHorizontal: 4 }}>{t('settings.privacy.backupNote')}</Text>
      {msg ? <View testID="backup-message" accessibilityLiveRegion="polite"><CautionPanel>{msg}</CautionPanel></View> : null}
      {pct !== undefined || progress.state ? <Card><StageProgress testID="backup-progress" state={progress.state ?? { stage: 'deriving', ...(pct !== undefined ? { done: pct, total: 100 } : {}) }} complete={progress.complete} footer={<TidbitFooter salt="backup" />} /></Card> : null}
      <TextField testID="backup-pass" label={t('settings.privacy.passphrase')} value={pass} onChangeText={setPass} />
      {mode === 'create' ? <TextField testID="backup-pass2" label={t('settings.privacy.passphraseConfirm')} value={pass2} onChangeText={setPass2} /> : <TextField testID="restore-code" label={t('settings.privacy.restoreCodeLabel')} value={code} onChangeText={setCode} />}
      <Button testID={mode === 'create' ? 'backup-create' : 'backup-restore'} icon={mode === 'create' ? <Shield /> : undefined} label={mode === 'create' ? t('settings.privacy.backupCreate') : t('settings.privacy.restorePick')} disabled={pct !== undefined || pass.length === 0} onPress={() => void (mode === 'create' ? create() : restore())} />
      {cloud && mode === 'create' ? (
        <View style={{ gap: 6 }}>
          <Text variant="caption" color="textSecondary" accessibilityRole="header" style={{ marginHorizontal: 4, fontSize: 13, lineHeight: 18, fontWeight: '600', letterSpacing: 0 }}>{t('settings.privacy.cloud.title')}</Text>
          <Group>
          <SwitchRow testID="cloud-switch" title={t('settings.privacy.cloud.switch', { service })} description={t('settings.privacy.cloud.switchDesc')} value={prefs.cloudBackup} onChange={(v) => void toggleCloud(v)} disabled={pct !== undefined} last />
          </Group>
        </View>
      ) : null}
      {cloud && mode === 'create' && link ? <TextField testID="link-code" label={t('settings.privacy.cloud.linkCode')} helper={t('settings.privacy.cloud.linkHelp')} value={code} onChangeText={setCode} /> : null}
      {cloud && mode === 'create' ? <Button testID="cloud-upload-now" kind="secondary" label={t('settings.privacy.cloud.uploadNow')} disabled={pct !== undefined || pass.length === 0} onPress={() => void uploadNow()} /> : null}
      {cloud && mode === 'restore' ? <Button testID="cloud-restore" kind="secondary" label={t('settings.privacy.cloud.restore', { service })} disabled={pct !== undefined || pass.length === 0} onPress={() => void restoreFromCloud()} /> : null}
      {cloud && lastUpload ? <Text testID="cloud-last" variant="bodySmall" color="textSecondary" style={{ marginHorizontal: 4 }}>{t('settings.privacy.cloud.lastUpload', { when: new Date(lastUpload).toLocaleString() })}</Text> : null}
    </SubScreen>
  );
}
