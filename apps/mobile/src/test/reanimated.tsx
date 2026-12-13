// Test stand-in for react-native-reanimated (aliased in vitest.config.ts): the real module needs the native runtime and does not load in jsdom.
// Animations finish at once (withTiming/withSpring return their target), shared values are plain boxes, and the entering/layout builders
// record what was asked of them in `cfg`, so a test can read the timing a primitive chose. Set `motionTest.reduce` to simulate Reduce Motion.
import { createElement, forwardRef, useRef } from 'react';
import { Text as RNText, View } from 'react-native';

export const motionTest = { reduce: false };

type Cfg = Record<string, unknown>;
class Builder {
  constructor(readonly name: string, readonly cfg: Cfg = {}) {}
  private with(patch: Cfg) { return new Builder(this.name, { ...this.cfg, ...patch }); }
  duration(v: number) { return this.with({ duration: v }); }
  delay(v: number) { return this.with({ delay: v }); }
  springify() { return this.with({ spring: true }); }
  damping(v: number) { return this.with({ damping: v }); }
  stiffness(v: number) { return this.with({ stiffness: v }); }
  mass(v: number) { return this.with({ mass: v }); }
  easing(v: unknown) { return this.with({ easing: v }); }
  reduceMotion(v: unknown) { return this.with({ reduceMotion: v }); }
  withInitialValues(v: unknown) { return this.with({ initial: v }); }
  withCallback(v: unknown) { return this.with({ callback: v }); }
}
export const FadeIn = new Builder('FadeIn');
export const FadeOut = new Builder('FadeOut');
export const FadeInDown = new Builder('FadeInDown');
export const FadeOutUp = new Builder('FadeOutUp');
export const LinearTransition = new Builder('LinearTransition');
export const ReduceMotion = { System: 'system', Always: 'always', Never: 'never' } as const;
export const Extrapolation = { CLAMP: 'clamp', EXTEND: 'extend', IDENTITY: 'identity' } as const;

export const useReducedMotion = () => motionTest.reduce;
export const useSharedValue = <T,>(init: T) => {
  const box = useRef<{ value: T; get: () => T; set: (v: T) => void }>(null as never);
  if (!box.current) { const b = { value: init, get: () => b.value, set: (v: T) => { b.value = v; } }; box.current = b; }
  return box.current;
};
export const useDerivedValue = <T,>(fn: () => T) => ({ value: fn(), get: fn });
export const useAnimatedStyle = <T,>(fn: () => T) => fn();
export const useAnimatedProps = <T,>(fn: () => T) => fn();
export const useAnimatedReaction = () => undefined;
export const cancelAnimation = () => undefined;
export const runOnJS = <F,>(f: F) => f;
export const withTiming = <T,>(v: T, _cfg?: unknown, cb?: (done: boolean) => void) => { cb?.(true); return v; };
export const withSpring = withTiming;
export const withDelay = <T,>(_ms: number, v: T) => v;
export const withRepeat = <T,>(v: T, _n?: number, _reverse?: boolean) => v;
export const withSequence = <T,>(...v: T[]) => v[v.length - 1] as T;
export const interpolate = (x: number, [a0, a1]: number[], [b0, b1]: number[]) => (b0 as number) + (((x - (a0 as number)) / ((a1 as number) - (a0 as number))) * ((b1 as number) - (b0 as number)));
const ease = (f?: unknown) => (typeof f === 'function' ? f : (t: number) => t);
export const Easing = { out: ease, in: ease, inOut: ease, linear: (t: number) => t, cubic: (t: number) => t, quad: (t: number) => t, ease: (t: number) => t, bezier: () => (t: number) => t };
export const ReducedMotionConfig = () => null;

export function createAnimatedComponent<P extends object>(Comp: React.ComponentType<P>) {
  return forwardRef<unknown, P & { animatedProps?: object; entering?: unknown; exiting?: unknown; layout?: unknown }>(function Animated({ animatedProps, entering: _e, exiting: _x, layout: _l, ...rest }, ref) {
    return createElement(Comp as never, { ...rest, ...animatedProps, ref } as never);
  });
}
const Animated = { View: createAnimatedComponent(View), Text: createAnimatedComponent(RNText), createAnimatedComponent };
export default Animated;
