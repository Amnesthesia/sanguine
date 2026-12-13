import { cleanup, fireEvent, render, screen } from '@testing-library/react';
import { Text } from 'react-native';
import { afterEach, describe, expect, it } from 'vitest';
import { motionTest } from '@/test/reanimated';
import {
  crossFade, crossFadeOut, duration, ENTER_MAX_STEPS, ENTER_STAGGER, enterCard, enterSpec, exitCard, listLayout, PressScale, pressStyle, rollIn, rollOut, spring, useCountUp,
} from './motion';

// the test stand-in for reanimated (src/test/reanimated.tsx) records each builder's settings in `cfg`
const cfg = (b: unknown) => (b as { cfg: Record<string, unknown> }).cfg;
afterEach(() => { cleanup(); motionTest.reduce = false; });

describe('motion tokens (P8-53)', () => {
  it('has the four durations and a gentle spring with a damping ratio of about 0.8 (§9.4)', () => {
    expect(duration).toEqual({ fast: 120, base: 220, slow: 360, dial: 600 });
    const { damping, stiffness, mass } = spring.gentle;
    expect(damping / (2 * Math.sqrt(stiffness * mass))).toBeCloseTo(0.8, 1);
    expect(spring.snappy.stiffness).toBeGreaterThan(spring.gentle.stiffness);
  });
});

describe('enterCard', () => {
  it('rises 8 pt with a 40 ms stagger per index, capped at 6 steps', () => {
    expect(enterSpec(0, false)).toMatchObject({ kind: 'rise', delay: 0, rise: 8 });
    expect(enterSpec(3, false).delay).toBe(3 * ENTER_STAGGER);
    expect(enterSpec(40, false).delay).toBe(ENTER_MAX_STEPS * ENTER_STAGGER);
    expect(enterSpec(-2, false).delay).toBe(0);
    expect(typeof enterCard(2, false)).toBe('function'); // a custom entering worklet
  });
  it('under Reduce Motion is the 120 ms cross-fade: no rise, no stagger', () => {
    expect(enterSpec(5, true)).toEqual({ kind: 'crossFade', delay: 0, rise: 0, duration: 120 });
    expect(cfg(enterCard(5, true))).toMatchObject({ duration: 120, reduceMotion: 'never' });
  });
});

describe('every primitive collapses to a short cross-fade under Reduce Motion', () => {
  it('crossFade and its exit are 120 ms fades', () => {
    expect(cfg(crossFade())).toMatchObject({ duration: 120 });
    expect(cfg(crossFadeOut())).toMatchObject({ duration: 120 });
    expect(cfg(exitCard())).toMatchObject({ duration: 120 });
  });
  it('listLayout: the spring layout glides normally and is dropped (rows cross-fade in and out) when reduced', () => {
    expect(cfg(listLayout(false))).toMatchObject({ spring: true, damping: spring.gentle.damping });
    expect(listLayout(true)).toBeUndefined();
  });
  it('rolling numerals: a rise and a lift normally, the cross-fade when reduced', () => {
    expect(typeof rollIn(false)).toBe('function');
    expect(typeof rollOut(false)).toBe('function');
    expect(cfg(rollIn(true))).toMatchObject({ duration: 120 });
    expect(cfg(rollOut(true))).toMatchObject({ duration: 120 });
  });
  it('pressStyle: scales and dims when pressed, only dims when reduced', () => {
    expect(pressStyle(1, false).transform[0]?.scale).toBeCloseTo(0.97);
    expect(pressStyle(1, true).transform[0]?.scale).toBe(1);
    expect(pressStyle(1, true).opacity).toBeLessThan(1);
    expect(pressStyle(0, false)).toEqual({ opacity: 1, transform: [{ scale: 1 }] });
    expect(pressStyle(1, false, 0.97, 0.5).opacity).toBeCloseTo(0.5 * 0.85);
  });
  it('PressScale renders its children and passes the press through, reduced or not', () => {
    for (const reduce of [false, true]) {
      motionTest.reduce = reduce;
      let n = 0;
      render(<PressScale accessibilityRole="button" accessibilityLabel="go" onPress={() => { n++; }}><Text>go</Text></PressScale>);
      fireEvent.click(screen.getByRole('button', { name: 'go' }));
      expect(n).toBe(1);
      cleanup();
    }
  });
  it('useCountUp lands on the target value, reduced or not', () => {
    for (const reduce of [false, true]) {
      motionTest.reduce = reduce;
      let sv: { value: number } | undefined;
      const C = ({ v }: { v: number }) => { sv = useCountUp(v, 0); return null; };
      const { rerender } = render(<C v={5} />);
      expect(sv?.value).toBe(5);
      rerender(<C v={9} />);
      expect(sv?.value).toBe(9);
      cleanup();
    }
  });
});
