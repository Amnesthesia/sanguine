import { useRouter } from 'expo-router';
import { useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { chosenLanguageName, phoneLanguageName } from '@/features/settings/language';
import { choiceOf, currentLifeStates, lifeStateHistory } from '@/features/settings/lifeState';
import { SettingsIcon } from '@/features/settings/SettingsIcon';
import { useApp } from '@/state/app';
import { Group, SettingsRow } from '@/ui/SettingsRow';
import { Screen } from '@/ui/Screen';

type Href = Parameters<ReturnType<typeof useRouter>['push']>[0];

export default function SettingsScreen() {
  const { t } = useTranslation();
  const router = useRouter();
  const { db, today, prefs, version } = useApp();
  const [life, setLife] = useState('');
  // biome-ignore lint/correctness/useExhaustiveDependencies: `version` re-reads the life state after every write
  useEffect(() => {
    if (!db) return;
    void lifeStateHistory(db).then((rows) => {
      const cur = currentLifeStates(rows, today)[0];
      setLife(t(`settings.lifeState.options.${cur ? choiceOf(cur) : 'none'}`));
    });
  }, [db, today, version, t]);
  const go = (path: string): (() => void) => () => router.push(path as Href);
  return (
    <Screen testID="screen-settings" title={t('settings.title')}>
      <Group>
        <SettingsRow testID="settings-life" leadingIcon={<SettingsIcon name="life" />} title={t('settings.lifeState.title')} description={life} onPress={go('/settings/lifestate')} />
        <SettingsRow testID="settings-health" leadingIcon={<SettingsIcon name="health" />} title={t('settings.health.title')} description={prefs.healthTypes.length ? t('settings.summary.healthN', { count: prefs.healthTypes.length, n: prefs.healthTypes.length }) : t('common.off')} onPress={go('/settings/health')} />
        <SettingsRow testID="settings-privacy" leadingIcon={<SettingsIcon name="privacy" />} title={t('settings.privacy.title')} description={`${t(prefs.appLock ? 'settings.summary.lockOn' : 'settings.summary.lockOff')} · ${t(prefs.cloudBackup ? 'settings.summary.backupOn' : 'settings.summary.backupOff')}`} onPress={go('/settings/privacy')} />
        <SettingsRow testID="settings-notifications" leadingIcon={<SettingsIcon name="notifications" />} title={t('settings.notifications.title')} description={t(prefs.notifications.enabled ? 'settings.summary.reminderOn' : 'settings.summary.reminderOff')} onPress={go('/settings/notifications')} />
        <SettingsRow testID="settings-appearance" leadingIcon={<SettingsIcon name="appearance" />} title={t('settings.appearance.title')} description={t(`settings.appearance.theme${prefs.theme === 'system' ? 'System' : prefs.theme === 'light' ? 'Light' : 'Dark'}`)} onPress={go('/settings/appearance')} />
        <SettingsRow testID="settings-language" leadingIcon={<SettingsIcon name="language" />} title={t('settings.language.title')} description={chosenLanguageName(prefs.language) ?? t('settings.language.phoneDesc', { name: phoneLanguageName() })} onPress={go('/settings/language')} />
        <SettingsRow testID="settings-tracking" leadingIcon={<SettingsIcon name="tracking" />} title={t('settings.tracking.title')} description={t('settings.summary.symptomsN', { count: prefs.symptoms.length, n: prefs.symptoms.length })} onPress={go('/settings/tracking')} />
        <SettingsRow testID="settings-about" leadingIcon={<SettingsIcon name="about" />} title={t('settings.about.title')} onPress={go('/settings/about')} last />
      </Group>
    </Screen>
  );
}
