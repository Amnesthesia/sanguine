import { useEffect } from 'react';
import { AccessibilityInfo, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { create } from 'zustand';
import { GlassSurface, useChromeBottom } from './GlassBar';
import { useTheme } from '@/theme';
import { useTranslation } from 'react-i18next';
import { AnimatedView, exitCard, PressScale, useEnterCard } from './motion';
import { Text } from './Text';

type ToastAction = { label: string; onPress: () => void };
// `seq` counts messages and `announced` is the last one read out, so a message is announced once even when the host showing it changes.
// `modals`: hosts mounted inside a native modal (the log sheet); the root host sits under the modal, so it yields while one exists.
const useToast = create<{ message: string | null; action?: ToastAction; seq: number; announced: number; modals: number }>(() => ({ message: null, seq: 0, announced: 0, modals: 0 }));
const dismiss = () => useToast.setState({ message: null, action: undefined });

// the toast rises in and fades out (P8-53, motion.ts); under Reduce Motion it only fades
/** Shows a short message at the top of the screen for a few seconds; a tap dismisses it. One at a time: a new one replaces it. */
const put = (message: string, action?: ToastAction) => useToast.setState((s) => ({ message, action, seq: s.seq + 1 }));
// P8-47: "Next period now ... (was ...)" is shown the moment the estimate is recomputed, just before the write's own toast; that one would replace it,
// so a toast with an action that follows within a moment carries the change line after its own words (its Undo undoes the same write).
let change: { message: string; at: number } | undefined;
export const showToast = (message: string, action?: ToastAction) => {
  const joined = action && change && Date.now() - change.at < 1500 ? `${message} ${change.message}` : message;
  change = undefined;
  put(joined, action);
};
/** The estimate-change toast (features/estimate/changeNote.ts): shown at once, and folded into a toast that follows it at once. */
export const showChangeToast = (message: string, action: ToastAction) => { change = { message, at: Date.now() }; put(message, action); };

/** Mounted once in the root layout. A message queued before it mounts (at launch, under the splash) shows when it does.
 *  `modal`: mount one inside a native modal screen, which covers the root host; only the modal host shows and announces while it exists.
 *  `top`: distance from the host's top edge, for a host with no Screen toolbar above it. Default: just under the active screen's toolbar. */
export function ToastHost({ modal, top }: { modal?: boolean; top?: number } = {}) {
  const { message, action, seq, modals } = useToast();
  const chromeBottom = useChromeBottom((s) => s.bottom);
  const theme = useTheme();
  const { t } = useTranslation();
  const insets = useSafeAreaInsets();
  const entering = useEnterCard(0);
  useEffect(() => {
    if (!modal) return;
    useToast.setState((s) => ({ modals: s.modals + 1 }));
    return () => useToast.setState((s) => ({ modals: s.modals - 1 }));
  }, [modal]);
  const active = modal || modals === 0;
  useEffect(() => {
    if (!message || !active) return;
    if (useToast.getState().announced !== seq) {
      useToast.setState({ announced: seq });
      AccessibilityInfo.announceForAccessibility(action ? t('chrome.actionAvailable', { message, label: action.label }) : message);
    }
    const id = setTimeout(dismiss, action ? 6000 : 4000);
    return () => clearTimeout(id);
  }, [message, action, seq, active, t]);
  if (!active) return null;
  // the host stays mounted while empty so the toast has a parent to fade out of
  return (
    <View pointerEvents="box-none" style={{ position: 'absolute', top: top ?? (chromeBottom || insets.top + theme.glass.inset + 60) + 8, left: theme.glass.inset, right: theme.glass.inset }}>
      {message ? <AnimatedView entering={entering} exiting={exitCard()}><GlassSurface><View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingVertical: 4, gap: 12 }}>
        <PressScale testID="toast" accessibilityRole="button" accessibilityLabel={message} onPress={dismiss} style={{ flex: 1, minHeight: 44, justifyContent: 'center' }}>
          <Text variant="bodySmall" color="textOnGlass">{message}</Text>
        </PressScale>
        {action ? <PressScale accessibilityRole="button" accessibilityLabel={action.label} style={{ minHeight: 44, justifyContent: 'center', paddingHorizontal: 8 }} onPress={() => {
          if (useToast.getState().action !== action) return;
          dismiss();
          action.onPress();
        }}><Text color="textOnGlass" style={{ fontWeight: '600', textDecorationLine: 'underline' }}>{action.label}</Text></PressScale> : null}
      </View></GlassSurface></AnimatedView> : null}
    </View>
  );
}
