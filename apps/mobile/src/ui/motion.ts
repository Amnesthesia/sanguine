// Motion foundation (P8-53, D-165, D-166): the one place that decides how things move. Tokens, then primitives built on Reanimated, so every
// animation runs on the UI thread. Every primitive takes Reduce Motion into account itself (hooks read `useReducedMotion`; the pure functions
// take `reduce`), so a call site cannot forget it: under Reduce Motion nothing travels, scales or springs, and what remains is a ~120 ms
// cross-fade (PLAN.md §8.9). Call sites use these, never one-off timings.
import { createElement, type ReactNode, useEffect, useRef } from 'react';
import { Pressable, type PressableProps, type StyleProp, type ViewStyle } from 'react-native';
import Animated, {
  Easing, FadeIn, FadeOut, interpolate, LinearTransition, ReduceMotion, useAnimatedStyle, useReducedMotion, useSharedValue, withDelay, withSequence, withSpring, withTiming,
} from 'react-native-reanimated';

/** Milliseconds. `dial` is §9.4's dial fill. */
export const duration = { fast: 120, base: 220, slow: 360, dial: 600 } as const;

/** Reanimated spring configs. `gentle` (cards, sheets) has a damping ratio of 0.8 (§9.4); `snappy` (presses, chips) is quicker and slightly livelier. */
export const spring = {
  gentle: { damping: 21, stiffness: 170, mass: 1 },
  snappy: { damping: 30, stiffness: 500, mass: 1 },
} as const;

/** The one ease-out curve (a cubic, decelerating). */
export const easeOut = Easing.out(Easing.cubic);

export const ENTER_STAGGER = 40;
export const ENTER_MAX_STEPS = 6;
export const ENTER_RISE = 8;
export const PRESS_SCALE = 0.97;
export const PRESS_DIM = 0.85;

/** What Reduce Motion collapses everything to: a short opacity fade. `ReduceMotion.Never` here only stops Reanimated cancelling this fade as well; it is already the reduced form. */
export const crossFade = () => FadeIn.duration(duration.fast).reduceMotion(ReduceMotion.Never);
export const crossFadeOut = () => FadeOut.duration(duration.fast).reduceMotion(ReduceMotion.Never);

export type EnterSpec = { kind: 'crossFade'; delay: 0; rise: 0; duration: number } | { kind: 'rise'; delay: number; rise: number; spring: 'gentle' };
type EntryAnimation = { initialValues: { opacity: number; transform: Array<{ translateY: number }> }; animations: { opacity: number; transform: Array<{ translateY: number }> } };
/** The decision behind `enterCard`, as data (the unit tests read it). */
export function enterSpec(index: number, reduce: boolean): EnterSpec {
  if (reduce) return { kind: 'crossFade', delay: 0, rise: 0, duration: duration.fast };
  return { kind: 'rise', delay: Math.min(Math.max(0, Math.floor(index)), ENTER_MAX_STEPS) * ENTER_STAGGER, rise: ENTER_RISE, spring: 'gentle' };
}

/** `entering` for a card or chip: fades in with an 8 pt rise, staggered 40 ms per index and capped at 6 steps so a long list does not crawl. Reduced: the cross-fade. */
export function enterCard(index: number, reduce: boolean) {
  const s = enterSpec(index, reduce);
  if (s.kind === 'crossFade') return crossFade();
  const { delay, rise } = s;
  const cfg = { ...spring.gentle, reduceMotion: ReduceMotion.System };
  // a custom entering worklet: the stock Fade builders cannot start from a given translateY
  return (): EntryAnimation => {
    'worklet';
    return {
      initialValues: { opacity: 0, transform: [{ translateY: rise }] },
      animations: { opacity: withDelay(delay, withSpring(1, cfg)), transform: [{ translateY: withDelay(delay, withSpring(0, cfg)) }] },
    };
  };
}
/** `enterCard` reading the system setting. Use this at call sites. */
export const useEnterCard = (index = 0) => enterCard(index, useReducedMotion());

/** `exiting` for a chip or card that leaves: a quick fade (the same under Reduce Motion). */
export const exitCard = () => crossFadeOut();

/** `layout` for a list or card whose size or rows change: neighbours glide with the gentle spring. Reduced: no layout animation (rows arriving or leaving cross-fade instead). */
export function listLayout(reduce: boolean) {
  if (reduce) return undefined;
  return LinearTransition.springify().damping(spring.gentle.damping).stiffness(spring.gentle.stiffness).mass(spring.gentle.mass).reduceMotion(ReduceMotion.System);
}
export const useListLayout = () => listLayout(useReducedMotion());

/** A shared value that rolls to `value` on the UI thread (a count, or a progress): 360 ms ease-out; reduced: a 120 ms fade of the number's own change, no travel. */
export function useCountUp(value: number, from?: number) {
  const reduce = useReducedMotion();
  const sv = useSharedValue(from ?? value);
  useEffect(() => {
    sv.value = withTiming(value, reduce ? { duration: duration.fast } : { duration: duration.slow, easing: easeOut });
  }, [value, reduce, sv]);
  return sv;
}

/** The pressed-state style as data: scale and dim by how far in the press is (0 to 1). */
export function pressStyle(progress: number, reduce: boolean, scale = PRESS_SCALE, resting = 1) {
  'worklet';
  return { opacity: resting * interpolate(progress, [0, 1], [1, PRESS_DIM]), transform: [{ scale: reduce ? 1 : interpolate(progress, [0, 1], [1, scale]) }] };
}

const AnimatedPressable = Animated.createAnimatedComponent(Pressable);
export type PressScaleProps = Omit<PressableProps, 'style' | 'children'> & {
  style?: StyleProp<ViewStyle>;
  children?: ReactNode;
  /** The opacity the control rests at (a disabled control is dimmed by its caller). */
  restingOpacity?: number;
  /** Pressed scale; 0.97 unless a large control wants less. */
  pressedScale?: number;
  /** When this changes (a selection, a strength), the control springs a small pop. Not on first render. */
  pop?: unknown;
};
/** A Pressable that scales to 0.97 and dims slightly while pressed, on the `snappy` spring. Reduced: no scale, a 120 ms dim. */
export function PressScale({ style, children, restingOpacity = 1, pressedScale = PRESS_SCALE, pop, onPressIn, onPressOut, ...rest }: PressScaleProps) {
  const reduce = useReducedMotion();
  const p = useSharedValue(0);
  const pulse = useSharedValue(0);
  const first = useRef(true);
  // biome-ignore lint/correctness/useExhaustiveDependencies: `pop` is the trigger, not a value the effect reads
  useEffect(() => {
    if (first.current) { first.current = false; return; }
    pulse.value = reduce ? 0 : withSequence(withTiming(1, { duration: duration.fast / 2 }), withSpring(0, spring.snappy));
  }, [pop, reduce, pulse]);
  const animated = useAnimatedStyle(() => {
    const s = pressStyle(p.value, reduce, pressedScale, restingOpacity);
    return { opacity: s.opacity, transform: [{ scale: (s.transform[0]?.scale ?? 1) * (1 + 0.05 * pulse.value) }] };
  });
  const to = (v: 0 | 1) => { p.value = reduce ? withTiming(v, { duration: duration.fast }) : withSpring(v, spring.snappy); };
  return createElement(AnimatedPressable, {
    ...rest,
    onPressIn: (e) => { to(1); onPressIn?.(e); },
    onPressOut: (e) => { to(0); onPressOut?.(e); },
    style: [style, animated],
  }, children);
}

/** A fill that grows in behind a selected control (a flow circle, a chip) and fades out when it is deselected: 220 ms ease-out; reduced: 120 ms. Put it first in the control. */
export function SelectFill({ on, color, radius = 999 }: { on: boolean; color: string; radius?: number }) {
  const reduce = useReducedMotion();
  const v = useSharedValue(on ? 1 : 0);
  useEffect(() => {
    v.value = withTiming(on ? 1 : 0, { duration: reduce ? duration.fast : duration.base, easing: easeOut });
  }, [on, reduce, v]);
  const style = useAnimatedStyle(() => ({ opacity: v.value, transform: [{ scale: reduce ? 1 : 0.92 + 0.08 * v.value }] }));
  return createElement(Animated.View, { pointerEvents: 'none', style: [{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, borderRadius: radius, backgroundColor: color }, style] });
}

/** Content that cross-fades when its `id` changes (the Insights segments): the new content fades in over 220 ms (120 under Reduce Motion, which is the same fade, shorter). */
export function SegmentContent({ id, children, style }: { id: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  return createElement(Animated.View, { key: id, style, entering: FadeIn.duration(reduce ? duration.fast : duration.base).reduceMotion(ReduceMotion.Never) }, children);
}

/** `entering` of a value that rolls in from below (a numeral): 14 pt rise, 220 ms ease-out. Reduced: the cross-fade. */
export function rollIn(reduce: boolean) {
  if (reduce) return crossFade();
  const cfg = { duration: duration.base, easing: easeOut };
  return (): EntryAnimation => {
    'worklet';
    return { initialValues: { opacity: 0, transform: [{ translateY: 14 }] }, animations: { opacity: withTiming(1, cfg), transform: [{ translateY: withTiming(0, cfg) }] } };
  };
}
/** `exiting` of a value that rolls out upwards. Reduced: the cross-fade out. */
export function rollOut(reduce: boolean) {
  if (reduce) return crossFadeOut();
  const cfg = { duration: duration.fast, easing: easeOut };
  return () => {
    'worklet';
    return { initialValues: { opacity: 1, transform: [{ translateY: 0 }] }, animations: { opacity: withTiming(0, cfg), transform: [{ translateY: withTiming(-14, cfg) }] } };
  };
}
/** A numeral (or any short value) that rolls to a new one when `id` changes: the old one leaves upwards as the new one rises in. Reduced: they cross-fade. */
export function Roll({ id, children, style }: { id: string; children?: ReactNode; style?: StyleProp<ViewStyle> }) {
  const reduce = useReducedMotion();
  return createElement(Animated.View, { key: id, style, entering: rollIn(reduce), exiting: rollOut(reduce) }, children);
}

/** Animated.View for call sites that only need a view with entering/exiting/layout props; they import it from here so reanimated stays behind this module. */
export const AnimatedView = Animated.View;
