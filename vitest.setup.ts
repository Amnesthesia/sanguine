import { vi } from 'vitest';
// Component tests (jsdom + react-native-web) need React's act environment flag.
(globalThis as { IS_REACT_ACT_ENVIRONMENT?: boolean }).IS_REACT_ACT_ENVIRONMENT = true;
// the haptic engine is native: every test sees a silent stand-in (ui/haptics.test.ts installs its own to check the calls)
vi.mock('expo-haptics', () => ({
  selectionAsync: async () => undefined, notificationAsync: async () => undefined, impactAsync: async () => undefined, performAndroidHapticsAsync: async () => undefined,
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' }, ImpactFeedbackStyle: { Light: 'light', Medium: 'medium' },
  AndroidHaptics: { Segment_Tick: 'segment-tick', Confirm: 'confirm', Reject: 'reject', Context_Click: 'context-click' },
}));
