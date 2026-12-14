// Today's cycle dial (D-121, PLAN.md §9.5): arcs on a track over the expected cycle length, one tick per day, today as a knob
// (a filled accent disc carrying the day number, so it reads as "you are here" and is not mistaken for the hollow ovulation point, D-182).
// Solid = logged, soft = estimate, graded green = fertile window estimate, blue ring = ovulation estimate.
import { colors, over } from '@sanguine/ui-tokens';
import { useTranslation } from 'react-i18next';
import { useEffect } from 'react';
import { View } from 'react-native';
import Animated, { useAnimatedProps, useAnimatedStyle, useReducedMotion, useSharedValue, withSpring, withTiming, type SharedValue } from 'react-native-reanimated';
import Svg, { Circle, Defs, G, Line, Path, type PathProps, RadialGradient, Stop } from 'react-native-svg';
import { useTheme } from '@/theme';
import { fertileAlpha } from '@/ui/fertileAlpha';
import { duration, easeOut, Roll, spring } from '@/ui/motion';
import { Text } from '@/ui/Text';
import { LARGE, useFontScale } from '@/ui/useFontScale';
import { arcPath } from './arc';
import type { DialArc, DialModel } from './dialModel';

const SIZE = 280;
const C = SIZE / 2;
const STROKE = 14;
const R = 120;
const CAP_DEG = (STROKE / 2 / R) * (180 / Math.PI); // round caps stick out by half the stroke, so arcs are inset to keep their nominal extent
const OVERLAP_DEG = 0.6; // butt-capped slices overlap a hair so no seam shows
const TICK_OUTER = 107;
const ESTIMATE_ALPHA = 0.3; // the light estimate band; dark draws the solid estimateSwatch token (3:1 on black, frames Today-Dark)
const EMPTY_TICKS = 28; // the empty track still draws four weeks of ticks (frame Today-Empty)
const RIM_R = R + STROKE / 2 - 0.75; // a thin solid edge on the outer rim of every estimate, so its extent does not rest on colour grading alone (>= 3:1 on the track, D-093)
const RIM = 1.5;
// The knob's drop shadow is dark in both themes; textPrimary is near-white in dark and would make a halo. Same ink as the card shadows in tokens.elevation.
const SHADOW = colors.light.textPrimary;
/** The today knob's outer radius: a 2.5 pt surface rim round the accent disc keeps it apart from a rose period arc beneath it. */
const KNOB_R = 15;
/** The knob's numeral shrinks for a three-digit day (a late period keeps today on the dial, dialModel). */
const knobFontFor = (day: number) => (day >= 100 ? 10 : 13);

const AnimatedPath = Animated.createAnimatedComponent(Path);
const AnimatedCircle = Animated.createAnimatedComponent(Circle);
/** The dial fills once per app launch, when Today first shows it (P8-53: 600 ms ease-out, clockwise from the top); later mounts show it filled. */
let dialFilled = false;
/** How far the fill has got past `deg`: a mark fades in as the sweep reaches it. */
const reveal = (sweep: number, deg: number) => {
  'worklet';
  return Math.min(1, Math.max(0, (sweep - deg) / 12 + 0.5));
};
const polar = (deg: number, r: number) => {
  'worklet';
  return { x: C + r * Math.sin((deg * Math.PI) / 180), y: C - r * Math.cos((deg * Math.PI) / 180) };
};

/** An arc on the track that is drawn up to the fill sweep and morphs (360 ms ease-out) when its ends move because the prediction changed. Runs on the UI thread. */
function ArcPath({ from, to, r, sweep, reduce, ...rest }: { from: number; to: number; r: number; sweep: SharedValue<number>; reduce: boolean } & Omit<PathProps, 'd'>) {
  const f = useSharedValue(from);
  const e = useSharedValue(to);
  useEffect(() => {
    const cfg = reduce ? { duration: duration.fast } : { duration: duration.slow, easing: easeOut };
    f.value = withTiming(from, cfg);
    e.value = withTiming(to, cfg);
  }, [from, to, reduce, f, e]);
  const animatedProps = useAnimatedProps(() => ({ d: arcPath(C, C, r, f.value, Math.max(f.value, Math.min(e.value, sweep.value))) }));
  return <AnimatedPath animatedProps={animatedProps} {...rest} />;
}

/** A circle fixed on the track that fades in as the fill sweep reaches its angle. */
function DialDot({ deg, sweep, radius, ...rest }: { deg: number; sweep: SharedValue<number>; radius: number } & Omit<React.ComponentProps<typeof Circle>, 'r' | 'cx' | 'cy'>) {
  const p = polar(deg, R);
  const animatedProps = useAnimatedProps(() => ({ opacity: reveal(sweep.value, deg) }));
  return <AnimatedCircle cx={p.x} cy={p.y} r={radius} animatedProps={animatedProps} {...rest} />;
}

/** The today knob: a filled disc with today's cycle day. It glides (gentle spring) to the new day when the day changes; going back to
 *  day 1 on a new cycle it jumps, never swinging backwards round the dial. A native view, not SVG, so the number moves with the disc. */
function Knob({ deg, day, sweep, reduce }: { deg: number; day: number; sweep: SharedValue<number>; reduce: boolean }) {
  const t = useTheme();
  const k = useSharedValue(deg);
  useEffect(() => {
    if (reduce || deg < k.value) k.value = deg; else k.value = withSpring(deg, spring.gentle);
  }, [deg, reduce, k]);
  const at = useAnimatedStyle(() => {
    const q = polar(k.value, R);
    return { opacity: reveal(sweep.value, k.value), transform: [{ translateX: q.x - KNOB_R }, { translateY: q.y - KNOB_R }] };
  });
  const size = knobFontFor(day);
  return (
    <Animated.View testID="dial-today-knob" style={[{ position: 'absolute', left: 0, top: 0, width: 2 * KNOB_R, height: 2 * KNOB_R, borderRadius: KNOB_R, borderWidth: 2.5, borderColor: t.c.surface, backgroundColor: t.c.accentFill, alignItems: 'center', justifyContent: 'center', boxShadow: `0 2px 4px ${SHADOW}29` }, at]}>
      {/* the same number as the centre's big one (onAccent on accentFill >= 4.5:1, tokens.test) */}
      <Text testID="dial-knob-day" tabular maxFontSizeMultiplier={1} style={{ fontSize: size, lineHeight: size + 4, fontWeight: '700', color: t.c.onAccent }}>{day}</Text>
    </Animated.View>
  );
}

/** The pill takes the colour of what it names: period rose, fertile window green, anything else neutral (a rose pill must never name the green window). */
export type PillTone = 'period' | 'fertile' | 'neutral';
export interface DialCentre { kicker: string; big: string; pill?: string; pillTone?: PillTone; sub?: string }
const pt = (deg: number, r: number) => ({ x: C + r * Math.sin((deg * Math.PI) / 180), y: C - r * Math.cos((deg * Math.PI) / 180) });

/** Fertile days grouped into runs of consecutive days; a gap starts a new band. */
const fertileRuns = (arcs: DialArc[]): DialArc[][] =>
  arcs.filter((a) => a.kind === 'fertile').sort((a, b) => a.from - b.from).reduce<DialArc[][]>((runs, a) => {
    const run = runs[runs.length - 1];
    if (run && run[run.length - 1]!.to === a.from - 1) run.push(a); else runs.push([a]);
    return runs;
  }, []);

export function CycleDial({ model, centre }: { model: DialModel; centre: DialCentre }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const reduce = useReducedMotion();
  const sweep = useSharedValue(dialFilled || reduce ? 360 : 0);
  useEffect(() => {
    if (!dialFilled && !reduce) sweep.value = withTiming(360, { duration: duration.dial, easing: easeOut });
    dialFilled = true;
  }, [reduce, sweep]);
  const stacked = useFontScale() > LARGE; // at large text the words leave the dial and stack beneath it
  const { days, arcs } = model;
  const deg = (boundary: number) => (boundary / days) * 360;
  const track = t.c.dialTrack;
  const estimateStroke = t.scheme === 'dark' ? { stroke: t.c.estimateSwatch } : { stroke: t.c.period, strokeOpacity: ESTIMATE_ALPHA };
  const tickDays = days > 0 ? days : EMPTY_TICKS;
  const span = (a: DialArc) => {
    const from = deg(a.from - 1) + CAP_DEG, to = deg(a.to) - CAP_DEG;
    return to > from ? { from, to } : { from: (from + to) / 2 - 0.3, to: (from + to) / 2 + 0.3 };
  };
  const logged = arcs.filter((a) => a.kind === 'period');
  const estimates = arcs.filter((a) => a.kind === 'periodEstimate');
  const runs = fertileRuns(arcs);
  const sliceColour = (a: DialArc) => over(t.c.fertile, fertileAlpha(a.p ?? 0), track);
  const todayDeg = model.todayDay ? deg(model.todayDay - 0.5) : undefined;
  const ovDeg = model.ovulationDay ? deg(model.ovulationDay - 0.5) : undefined;

  // a one-day range is spoken as "on day 13", never "days 13 to 13"; each separate fertile run gets its own sentence
  const spoken = (key: string, from: number, to: number) => (from === to ? tr(`${key}One`, { day: from }) : tr(key, { from, to }));
  const nextArc = estimates.reduce<DialArc | undefined>((m, a) => (!m || a.from > m.from ? a : m), undefined);
  const label = days === 0
    // the empty dial's big value is a dash placeholder, which a screen reader would speak as "dash"
    ? [centre.kicker, /\d/.test(centre.big) ? centre.big : '', centre.pill, centre.sub].filter(Boolean).join('. ')
    : [
      model.todayDay ? tr('today.dial.day', { day: model.todayDay }) : '',
      ...logged.map((a) => spoken('today.dial.periodLogged', a.from, a.to)),
      ...estimates.filter((a) => a !== nextArc).map((a) => spoken('today.dial.periodEnding', a.from, a.to)),
      ...runs.map((r) => tr('today.dial.fertile', { from: r[0]!.from, to: r[r.length - 1]!.to })), // never one day: dialModel draws two or more
      model.ovulationDay ? tr('today.dial.ovulation', { day: model.ovulationDay }) : '',
      nextArc ? spoken('today.dial.next', nextArc.from, nextArc.to) : '',
      centre.pill ? `${centre.pill}.` : '',
      centre.sub ? `${centre.sub}.` : '',
    ].filter(Boolean).join(' ');

  // the knob is named first: without it people could not tell what the marker on the ring was for (owner feedback, D-182)
  const legend = [
    model.todayDay ? { key: 'today', swatch: { width: 14, height: 14, borderRadius: 7, backgroundColor: t.c.accentFill, borderWidth: 2, borderColor: t.c.surface, boxShadow: `0 0 0 1px ${t.c.textOnGlass}99` } } : null,
    logged.length ? { key: 'period', swatch: { backgroundColor: t.c.period } } : null,
    estimates.length ? { key: 'estimate', swatch: { backgroundColor: t.c.estimateSwatch } } : null,
    runs.length ? { key: 'fertile', swatch: { backgroundColor: over(t.c.fertile, 0.6, t.c.bg) } } : null,
    model.ovulationDay ? { key: 'ovulation', swatch: { borderWidth: 2, borderColor: t.c.ovulation } } : null,
  ].filter((x): x is NonNullable<typeof x> => x !== null);

  const kicker = <Text variant="caption" color="textOnGlass" style={{ fontWeight: '600', letterSpacing: 0.8 }}>{centre.kicker}</Text>;
  const bigNumber = <Roll id={centre.big}><Text tabular maxFontSizeMultiplier={1} style={{ fontSize: 64, lineHeight: 66, fontWeight: '700', letterSpacing: -1.5 }}>{centre.big}</Text></Roll>;
  const pillAndSub = (
    <>
      {centre.pill ? <View testID="dial-pill" style={{ marginTop: 4, paddingVertical: 4, paddingHorizontal: 10, borderRadius: 12, backgroundColor: centre.pillTone === 'period' ? t.c.accentSoft : centre.pillTone === 'fertile' ? `${t.c.fertile}33` : t.chipBg }}><Text variant="bodySmall" style={{ color: centre.pillTone === 'period' ? t.c.onAccentSoft : t.c.textPrimary, fontWeight: '600', fontSize: 13, lineHeight: 17 }}>{centre.pill}</Text></View> : null}
      {centre.sub ? <Text variant="caption" color="textOnGlass" style={{ marginTop: 6, maxWidth: 176, textAlign: 'center' }}>{centre.sub}</Text> : null}
    </>
  );

  return (
    <View style={{ alignItems: 'center', gap: 10 }}>
      <View testID="cycle-dial" accessible accessibilityRole="image" accessibilityLabel={label} style={{ width: SIZE, height: SIZE, alignSelf: 'center', flexShrink: 0 }}>
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ width: SIZE, height: SIZE, direction: 'ltr' }}>
          <Svg width={SIZE} height={SIZE} viewBox={`0 0 ${SIZE} ${SIZE}`} style={{ position: 'absolute' }}>
            <Defs>
              <RadialGradient id="dialCentre" cx="0.5" cy="0.4" r="0.65">
                <Stop offset="0" stopColor={t.c.surface} />
                <Stop offset="0.52" stopColor={t.c.surface} />
                <Stop offset="1" stopColor={t.c.accentSoft} stopOpacity={t.scheme === 'dark' ? 0.7 : 0.55} />
              </RadialGradient>
            </Defs>
            <Circle cx={C} cy={C} r={90} fill="url(#dialCentre)" />
            <Circle cx={C} cy={C} r={R} stroke={track} strokeWidth={STROKE} fill="none" />
            {Array.from({ length: tickDays }, (_, d) => {
              const major = d % 7 === 0;
              const a = pt((d / tickDays) * 360, TICK_OUTER), b = pt((d / tickDays) * 360, TICK_OUTER - (major ? 6 : 3));
              // biome-ignore lint/suspicious/noArrayIndexKey: a tick's day number is its identity
              return <Line key={d} x1={a.x} y1={a.y} x2={b.x} y2={b.y} stroke={t.c.textOnGlass} strokeOpacity={major ? 0.55 : 0.25} strokeWidth={major ? 1.6 : 1.2} strokeLinecap="round" />;
            })}
            {runs.map((run) => {
              const first = run[0]!, last = run[run.length - 1]!;
              const start = deg(first.from - 1) + CAP_DEG, end = deg(last.to) - CAP_DEG;
              return (
                <G key={`fertile-${first.from}`}>
                  {run.map((a, i) => {
                    const from = i === 0 ? start : deg(a.from - 1) - OVERLAP_DEG, to = i === run.length - 1 ? end : deg(a.to);
                    return <ArcPath key={a.from} from={from} to={to} r={R} sweep={sweep} reduce={reduce} stroke={sliceColour(a)} strokeWidth={STROKE} fill="none" />;
                  })}
                  <ArcPath from={start} to={end} r={RIM_R} sweep={sweep} reduce={reduce} stroke={t.c.fertile} strokeWidth={RIM} fill="none" />
                  <DialDot deg={start} sweep={sweep} radius={STROKE / 2} fill={sliceColour(first)} />
                  <DialDot deg={end} sweep={sweep} radius={STROKE / 2} fill={sliceColour(last)} />
                </G>
              );
            })}
            {/* the arc's slot among the logged or the estimated arcs is its identity, so a changed prediction moves the same arc instead of drawing a new one */}
            {estimates.map((a, i) => (
              // biome-ignore lint/suspicious/noArrayIndexKey: see above
              <G key={`e${i}`}>
                <ArcPath {...span(a)} r={R} sweep={sweep} reduce={reduce} {...estimateStroke} strokeWidth={STROKE} strokeLinecap="round" fill="none" />
                <ArcPath {...span(a)} r={RIM_R} sweep={sweep} reduce={reduce} stroke={t.c.period} strokeWidth={RIM} strokeDasharray="3 3" fill="none" />
              </G>
            ))}
            {/* biome-ignore lint/suspicious/noArrayIndexKey: see above */}
            {logged.map((a, i) => <ArcPath key={`p${i}`} {...span(a)} r={R} sweep={sweep} reduce={reduce} stroke={t.c.period} strokeWidth={STROKE} strokeLinecap="round" fill="none" />)}
            {ovDeg !== undefined ? (<>
              <DialDot deg={ovDeg} sweep={sweep} radius={12} fill={t.c.ovulation} fillOpacity={0.2} />
              <DialDot deg={ovDeg} sweep={sweep} radius={7} fill={t.c.surface} stroke={t.c.ovulation} strokeWidth={2.2} />
            </>) : null}
          </Svg>
          {todayDeg !== undefined ? <Knob deg={todayDeg} day={model.todayDay!} sweep={sweep} reduce={reduce} /> : null}
          <View pointerEvents="none" style={{ position: 'absolute', left: 50, top: 50, width: 180, height: 180, alignItems: 'center', justifyContent: 'center', gap: 2 }}>
            {stacked ? bigNumber : (<>{kicker}{bigNumber}{pillAndSub}</>)}
          </View>
        </View>
      </View>
      {stacked ? <View style={{ alignItems: 'center', gap: 2 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">{kicker}{pillAndSub}</View> : null}
      {legend.length ? (
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 14, rowGap: 6 }}>
          {legend.map((l) => (
            <View key={l.key} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
              <View style={[{ width: 10, height: 10, borderRadius: 5 }, l.swatch]} />
              <Text variant="caption" color="textOnGlass">{tr(`today.dial.legend.${l.key}`)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </View>
  );
}
