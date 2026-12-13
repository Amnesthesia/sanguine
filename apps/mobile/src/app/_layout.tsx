import { CormorantGaramond_500Medium, useFonts } from '@expo-google-fonts/cormorant-garamond';
import { DarkTheme, DefaultTheme, Stack, ThemeProvider as NavThemeProvider } from 'expo-router';
import * as SplashScreen from 'expo-splash-screen';
import { StatusBar } from 'expo-status-bar';
import { useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Alert, AppState, Text as RNText, View } from 'react-native';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { SafeAreaProvider } from 'react-native-safe-area-context';
import '@/i18n';
import { useApp } from '@/state/app';
import { LockGate } from '@/features/lock/LockGate';
import { ScreenProtection } from '@/features/lock/ScreenProtection';
import { BrandSplash } from '@/features/splash/BrandSplash';
import { taglineFor } from '@/features/splash/tagline';
import { isTeen } from '@/data/prefs';
import { applyDownloaded, CHECK_GAP_MS, checkQuietly, noteLaunchedUpdate } from '@/features/updates/updates';
import '@/services/health/backgroundTask';
import { ThemeProvider, useTheme } from '@/theme';
import { Button } from '@/ui/Button';
import { showToast, ToastHost } from '@/ui/Toast';

void SplashScreen.preventAutoHideAsync();

function Shell() {
  const t = useTheme();
  const status = useApp((s) => s.status);
  const onboarded = useApp((s) => s.onboarded);
  const error = useApp((s) => s.error);
  const keyMismatch = useApp((s) => s.keyMismatch);
  const startFresh = useApp((s) => s.startFresh);
  const retry = useApp((s) => s.retry);
  const { t: tr } = useTranslation();
  const nav = t.scheme === 'dark' ? DarkTheme : DefaultTheme;
  if (status === 'error' && keyMismatch) {
    const confirm = () => Alert.alert(tr('errors.keyMismatch.confirmTitle'), tr('errors.keyMismatch.confirmBody'), [
      { text: tr('common.cancel'), style: 'cancel' },
      { text: tr('errors.keyMismatch.confirm'), style: 'destructive', onPress: () => void startFresh() },
    ]);
    return (
      <View testID="screen-key-mismatch" style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: t.screenBg }}>
        <RNText accessibilityRole="header" style={{ color: t.c.textPrimary, fontSize: 18, fontWeight: '600' }}>{tr('errors.keyMismatch.title')}</RNText>
        <RNText style={{ color: t.c.textPrimary, fontSize: 16, lineHeight: 24 }}>{tr('errors.keyMismatch.body')}</RNText>
        <Button testID="start-fresh" label={tr('errors.keyMismatch.action')} kind="destructive" onPress={confirm} />
      </View>
    );
  }
  // any other open failure: nothing is deleted; the error text is kept for a support question, and the open can be retried (I-19, D-075)
  if (status === 'error')
    return (
      <View testID="screen-open-failed" style={{ flex: 1, justifyContent: 'center', padding: 24, gap: 16, backgroundColor: t.screenBg }}>
        <RNText accessibilityRole="header" style={{ color: t.c.textPrimary, fontSize: 18, fontWeight: '600' }}>{tr('errors.loadFailed')}</RNText>
        <RNText style={{ color: t.c.textPrimary, fontSize: 16, lineHeight: 24 }}>{tr('errors.openFailedBody')}</RNText>
        {error ? <RNText selectable style={{ color: t.c.textSecondary, fontSize: 13, lineHeight: 18 }}>{error}</RNText> : null}
        <Button testID="open-retry" label={tr('common.tryAgain')} onPress={() => void retry()} />
      </View>
    );
  return (
    <NavThemeProvider value={{ ...nav, colors: { ...nav.colors, background: t.screenBg, card: t.screenBg, text: t.c.textPrimary, primary: t.c.accent, border: t.hairline } }}>
      <StatusBar style={t.scheme === 'dark' ? 'light' : 'dark'} />
      <Stack screenOptions={{ headerShown: false, contentStyle: { backgroundColor: t.screenBg } }}>
        <Stack.Protected guard={!onboarded}>
          <Stack.Screen name="onboarding" />
        </Stack.Protected>
        <Stack.Protected guard={onboarded}>
          <Stack.Screen name="(tabs)" />
          <Stack.Screen name="log" options={{ presentation: 'modal' }} />
          <Stack.Screen name="catch-up" options={{ presentation: 'modal' }} />
          <Stack.Screen name="day/[date]" />
          <Stack.Screen name="cycle/[id]" />
          <Stack.Screen name="year/[year]" />
          <Stack.Screen name="settings/lifestate" />
          <Stack.Screen name="settings/health" />
          <Stack.Screen name="settings/privacy" />
          <Stack.Screen name="settings/import-clue" />
          <Stack.Screen name="settings/calendar" />
          <Stack.Screen name="settings/report" />
          <Stack.Screen name="settings/backup" />
          <Stack.Screen name="settings/legal" />
          <Stack.Screen name="settings/notifications" />
          <Stack.Screen name="settings/appearance" />
          <Stack.Screen name="settings/tracking" />
          <Stack.Screen name="settings/about" />
          <Stack.Screen name="settings/how" />
        </Stack.Protected>
        <Stack.Screen name="dev/seed" />
        <Stack.Screen name="dev/health-seed" />
      </Stack>
    </NavThemeProvider>
  );
}

export default function RootLayout() {
  const [fontsLoaded] = useFonts({ CormorantGaramond_500Medium });
  const status = useApp((s) => s.status);
  const theme = useApp((s) => s.prefs.theme);
  const init = useApp((s) => s.init);
  const refresh = useApp((s) => s.refresh);
  const [splashShown, setSplashShown] = useState(false);
  const splashDone = useCallback(() => setSplashShown(true), []);
  const launchCount = useApp((s) => s.launchCount);
  const profile = useApp((s) => s.profile);
  const today = useApp((s) => s.today);
  const { t: trSplash } = useTranslation();
  const db = useApp((s) => s.db);

  useEffect(() => { void init(); }, [init]);
  // a new day, or coming back to the app, recomputes today's prediction
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') void refresh(); });
    return () => sub.remove();
  }, [refresh]);
  // the first launch of a new over-the-air update says so once (D-103)
  useEffect(() => {
    if (db) void noteLaunchedUpdate(db).then((isNew) => { if (isNew) showToast(trSplash('settings.about.justUpdated')); }, () => undefined);
  }, [db, trSplash]);
  // the app looks for an update now, every 30 minutes while it is open, and each time it comes back to the foreground; a download is applied on a return after
  // five minutes away, otherwise at the next cold start (the native check runs only at a cold start, and a phone keeps the app in memory for days)
  useEffect(() => {
    let leftAt: number | null = null;
    const look = () => { void checkQuietly(); };
    look();
    const timer = setInterval(look, CHECK_GAP_MS);
    const sub = AppState.addEventListener('change', (st) => {
      if (st === 'background') { leftAt = Date.now(); return; }
      if (st !== 'active') return;
      const away = leftAt === null ? 0 : Date.now() - leftAt;
      leftAt = null;
      void applyDownloaded(away).then((restarted) => { if (!restarted) look(); });
    });
    return () => { clearInterval(timer); sub.remove(); };
  }, []);
  const ready = fontsLoaded && status !== 'loading';
  useEffect(() => { if (ready) void SplashScreen.hideAsync(); }, [ready]);
  // the capture block must not wait for fonts and data: it is applied from the first frame (D-049, review finding)
  if (!ready) return <ScreenProtection />;

  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
    <SafeAreaProvider>
      <ThemeProvider pref={theme}>
        <LockGate>
          <Shell />
          {/* under the lock screen, and only after the splash so the message is not spent behind it */}
          {splashShown ? <ToastHost /> : null}
        </LockGate>
        <ScreenProtection />
        {!splashShown && <BrandSplash tagline={taglineFor(launchCount, trSplash('app.taglines', { returnObjects: true }) as string[], isTeen(profile, today))} onDone={splashDone} />}
      </ThemeProvider>
    </SafeAreaProvider>
    </GestureHandlerRootView>
  );
}
