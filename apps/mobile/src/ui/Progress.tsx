// A bar and a stage label for a wait that takes real time (P8-56): backup, imports, Health sync, export, the report.
// Determinate when the total is known, a moving segment when it is not; Reduce Motion keeps the segment still. A screen reader gets a progress bar
// with its value, and hears the end once (D-166).
import type { TFunction } from 'i18next';
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { AccessibilityInfo, type LayoutChangeEvent, View } from 'react-native';
import type { ProgressState } from '@/data/progress';
import { useTheme } from '@/theme';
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
  const [still, setStill] = useState(false);
  // the moving segment steps on a timer (no animation library); under Reduce Motion it stays still
  const [pos, setPos] = useState(0);
  useEffect(() => { void AccessibilityInfo.isReduceMotionEnabled().then(setStill).catch(() => {}); }, []);
  useEffect(() => {
    if (f !== undefined || still || width === 0) return;
    const id = setInterval(() => setPos((p) => (p + 0.03) % 1), 50);
    return () => clearInterval(id);
  }, [f, still, width]);
  const announced = useRef(false);
  useEffect(() => {
    if (complete && !announced.current) { announced.current = true; AccessibilityInfo.announceForAccessibility(tr('progress.stage.done')); }
    if (!complete) announced.current = false;
  }, [complete, tr]);
  const seg = Math.round(width * 0.35);
  return (
    <View testID={testID} style={{ gap: 8 }}>
      <View
        accessible accessibilityRole="progressbar" accessibilityLabel={label} accessibilityLiveRegion="polite"
        {...(f === undefined ? { 'aria-valuetext': label } : { 'aria-valuemin': 0, 'aria-valuemax': 100, 'aria-valuenow': Math.round(f * 100) })}
        style={{ gap: 6 }}>
        <Text variant="bodySmall" testID={testID ? `${testID}-label` : undefined}>{label}</Text>
        <View testID={testID ? `${testID}-bar` : undefined} onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)} style={{ height: TRACK, borderRadius: TRACK / 2, overflow: 'hidden', backgroundColor: t.chipBg }}>
          {f !== undefined
            ? <View style={{ height: TRACK, width: `${Math.round(f * 100)}%`, borderRadius: TRACK / 2, backgroundColor: t.c.accent }} />
            : <View style={{ height: TRACK, width: still ? '40%' : seg, borderRadius: TRACK / 2, backgroundColor: t.c.accent, ...(still ? {} : { marginLeft: Math.round(-seg + pos * (width + seg)) }) }} />}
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
