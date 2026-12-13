// A bar and a stage label for a wait that takes real time (P8-56): backup, imports, Health sync, export, the report.
// Determinate when the total is known, a moving segment when it is not. Both move on the UI thread (Reanimated), so the segment keeps moving while
// the JS thread is busy deriving a key or parsing a file; Reduce Motion keeps it still and the fill jumps. A screen reader gets a progress bar
// with its value, and hears the end once (D-166).
import type { TFunction } from 'i18next';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import Animated, { cancelAnimation, Easing, useAnimatedStyle, useReducedMotion, useSharedValue, withRepeat, withTiming } from 'react-native-reanimated';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, type LayoutChangeEvent, View } from 'react-native';
import type { ProgressState } from '@/data/progress';
import { useTheme } from '@/theme';
import { duration as motionDuration, easeOut } from './motion';
import { Text } from './Text';

const TRACK = 8;

export interface ProgressProps {
  /** What is happening now, already worded. */
  label: string;
  /** How far through: both set means a determinate bar. */
  done?: number;
  total?: number;
  /** True once the work has finished: the bar fills and the end is announced. */
  complete?: boolean;
  /** Room under the bar (the "Did you know?" tidbit goes here). */
  footer?: ReactNode;
  testID?: string;
}

const fraction = (done?: number, total?: number): number | undefined => (done !== undefined && total !== undefined && total > 0 ? Math.min(1, Math.max(0, done / total)) : undefined);

export function Progress({ label, done, total, complete, footer, testID }: ProgressProps) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const f = complete ? 1 : fraction(done, total);
  const [width, setWidth] = useState(0);
  const still = useReducedMotion();
  const busy = f === undefined;
  // the busy segment sweeps the track every 1.4 s until the total is known; the fill glides to each new value
  const sweep = useSharedValue(0);
  const fill = useSharedValue(f ?? 0);
  useEffect(() => {
    if (!busy || still || width === 0) { cancelAnimation(sweep); return; }
    sweep.value = 0;
    sweep.value = withRepeat(withTiming(1, { duration: 1400, easing: Easing.inOut(Easing.quad) }), -1, false);
    return () => cancelAnimation(sweep);
  }, [busy, still, width, sweep]);
  useEffect(() => {
    if (f === undefined) return;
    fill.value = still ? f : withTiming(f, { duration: motionDuration.base, easing: easeOut });
  }, [f, still, fill]);
  const announced = useRef(false);
  useEffect(() => {
    if (complete && !announced.current) { announced.current = true; AccessibilityInfo.announceForAccessibility(tr('progress.stage.done')); }
    if (!complete) announced.current = false;
  }, [complete, tr]);
  const seg = Math.round(width * 0.35);
  const segStyle = useAnimatedStyle(() => ({ transform: [{ translateX: -seg + sweep.value * (width + seg) }] }));
  const fillStyle = useAnimatedStyle(() => ({ width: `${Math.round(fill.value * 100)}%` }));
  return (
    <View testID={testID} style={{ gap: 8 }}>
      <View
        accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite"
        {...(f === undefined ? { 'aria-valuetext': label } : { 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(f * 100) })}
        style={{ gap: 6 }}>
        <Text variant="bodySmall" testID={testID ? `${testID}-label` : undefined}>{label}</Text>
        <View testID={testID ? `${testID}-bar` : undefined} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height: TRACK, borderRadius: TRACK / 2, overflow: 'hidden', backgroundColor: t.chipBg }}>
          {!busy
            ? <Animated.View testID={testID ? `${testID}-fill` : undefined} style={[{ height: TRACK, borderRadius: TRACK / 2, backgroundColor: t.c.accent }, fillStyle]} />
            : still
              ? <View testID={testID ? `${testID}-segment` : undefined} style={{ height: TRACK, width: '40%', borderRadius: TRACK / 2, backgroundColor: t.c.accent }} />
              : <Animated.View testID={testID ? `${testID}-segment` : undefined} style={[{ height: TRACK, width: seg, borderRadius: TRACK / 2, backgroundColor: t.c.accent }, segStyle]} />}
        </View>
      </View>
      {footer}
    </View>
  );
}

/** The words for a stage id (copy `progress.stage.*`): "Day 34 of 78", "2 of 5 types"; an id with no words reads "Working". */
export function stageLabel(tr: TFunction, s: ProgressState): string {
  const key = `progress.stage.${s.stage}`;
  return String(tr(tr(key, { defaultValue: '' }) ? key : 'progress.stage.working', { done: s.done ?? 0, total: s.total ?? 0 }));
}

const DETERMINATE = new Set(['deriving', 'days', 'events', 'types']);

/** `Progress` for a `ProgressState` reported by an operation. */
export function StageProgress({ state, complete, footer, testID }: { state: ProgressState; complete?: boolean; footer?: ReactNode; testID?: string }) {
  const { t } = useTranslation();
  const det = DETERMINATE.has(state.stage);
  return <Progress testID={testID} label={stageLabel(t, state)} {...(det && state.done !== undefined ? { done: state.done } : {})} {...(det && state.total !== undefined ? { total: state.total } : {})} {...(complete !== undefined ? { complete } : {})} {...(footer ? { footer } : {})} />;
}
