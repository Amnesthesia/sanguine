// The haptic vocabulary (P8-54): four named events, the only code that touches expo-haptics (a test enforces it). A "Haptics" switch in Settings >
// Appearance turns them all off (state/app.ts feeds it the pref); the OS's own system-haptics setting still applies on iOS.
// expo-haptics 57.0.3 API (read from its shipped types, D-NEW-P8-54): selectionAsync, notificationAsync(NotificationFeedbackType.{Success,Warning,Error}),
// impactAsync(ImpactFeedbackStyle.{Light,Medium,Heavy,Rigid,Soft}), and Android-only performAndroidHapticsAsync(AndroidHaptics.*), which needs no VIBRATE
// permission, so Android uses it where a closer match exists: Segment_Tick, Confirm, Reject and Context_Click.
import * as Haptics from 'expo-haptics';
import { Platform } from 'react-native';

export type HapticEvent = 'select' | 'success' | 'remove' | 'warn';

let enabled = true;
export const setHapticsEnabled = (on: boolean) => { enabled = on; };

type Call = () => Promise<void>;
/** The expo-haptics call each event makes, per platform. Exported for the tests. */
export const HAPTIC_CALLS: Record<HapticEvent, { ios: Call; android: Call }> = {
  select: { ios: () => Haptics.selectionAsync(), android: () => Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Segment_Tick) },
  success: { ios: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Success), android: () => Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Confirm) },
  remove: { ios: () => Haptics.impactAsync(Haptics.ImpactFeedbackStyle.Medium), android: () => Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Context_Click) },
  warn: { ios: () => Haptics.notificationAsync(Haptics.NotificationFeedbackType.Warning), android: () => Haptics.performAndroidHapticsAsync(Haptics.AndroidHaptics.Reject) },
};

/** Fire an event. Never throws or waits: a device without a haptic engine just does nothing. */
export function haptic(event: HapticEvent): void {
  if (!enabled) return;
  const call = Platform.OS === 'android' ? HAPTIC_CALLS[event].android : HAPTIC_CALLS[event].ios;
  void call().catch(() => undefined);
}
