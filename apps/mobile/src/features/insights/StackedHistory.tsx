// Stacked cycle history (P8-58): one row per cycle, lined up by cycle day, drawn with react-native-svg. It shows what she logged and claims no
// pattern; symptoms never change an estimate (the caption says so). Meaning is never colour alone: a period day is a block, spotting a small dot,
// each symptom its own shape and lane, energy a line, and the chips carry the same shapes.
import type { DailyLog, ISODate } from '@sanguine/engine';
import { useMemo, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { Pressable, ScrollView, View } from 'react-native';
import Svg, { Circle, Line, Polygon, Polyline, Rect, Text as SvgText } from 'react-native-svg';
import { useTheme } from '@/theme';
import { Card } from '@/ui/Card';
import { Chips } from '@/ui/Chips';
import { formatDay } from '@/ui/format';
import { Text } from '@/ui/Text';
import { useFontScale } from '@/ui/useFontScale';
import { type Alignment, MAX_STACK_SYMPTOMS, type StackCycle, type StackRow, stackModel, stackSymptomOptions, topSymptoms } from './stackModel';

const SHAPES = ['circle', 'diamond', 'triangle'] as const;
type Hue = 'accent' | 'focus' | 'flag';
const HUES: Hue[] = ['accent', 'focus', 'flag'];

function Mark({ slot, cx, cy, r, fill }: { slot: number; cx: number; cy: number; r: number; fill: string }) {
  const shape = SHAPES[slot % 3];
  if (shape === 'circle') return <Circle cx={cx} cy={cy} r={r} fill={fill} />;
  const pts = shape === 'diamond' ? `${cx},${cy - r} ${cx + r},${cy} ${cx},${cy + r} ${cx - r},${cy}` : `${cx},${cy - r} ${cx + r},${cy + r * 0.8} ${cx - r},${cy + r * 0.8}`;
  return <Polygon points={pts} fill={fill} />;
}

/** The spoken summary of a row: "Cycle starting 1 Sep, 29 days, 5 bleed days, headache on days 26 and 27". */
export function rowSummary(r: StackRow, tr: (k: string, o?: Record<string, unknown>) => string): string {
  const date = formatDay(r.startISO);
  const head = r.length === undefined ? tr('insights.stack.rowOpen', { date, n: Math.max(1, r.shownDays) }) : tr('insights.stack.rowCycle', { date, n: r.length });
  return [
    head,
    r.bleedDays ? tr('insights.bleedDays', { n: r.bleedDays }) : null,
    ...Object.entries(r.symptomDays).map(([code, days]) => tr('insights.stack.rowSymptom', { name: tr(`symptom.${code}`, { defaultValue: code }), days: days.join(', ') })),
    r.energy.length ? tr('insights.stack.rowEnergy', { n: r.energy.length }) : null,
    r.hiddenDays ? tr('insights.stack.rowHidden', { n: r.hiddenDays }) : null,
    r.setAside ? tr('insights.stack.rowSetAside', { quality: tr(`insights.quality.${r.quality}`) }) : null,
  ].filter(Boolean).join(', ');
}

export function StackedHistory({ cycles, logs, energy, today }: { cycles: readonly StackCycle[]; logs: readonly DailyLog[]; energy: ReadonlyArray<{ day: ISODate; level: number }>; today: ISODate }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const fs = Math.min(Math.max(useFontScale(), 1), 2);
  const [align, setAlign] = useState<Alignment>('start');
  const [picked, setPicked] = useState<string[] | undefined>(undefined);
  const options = useMemo(() => stackSymptomOptions(logs), [logs]);
  const chosen = picked ?? topSymptoms(logs);
  const model = useMemo(() => stackModel(cycles, logs, { align, symptoms: chosen, today, energy }), [cycles, logs, align, chosen, today, energy]);
  const toggle = (code: string) => setPicked(chosen.includes(code) ? chosen.filter((c) => c !== code) : chosen.length >= MAX_STACK_SYMPTOMS ? chosen : [...chosen, code]);

  const cell = 12 * fs;
  const labelW = 78 * fs;
  const lane = 8 * fs;
  const nSym = chosen.length;
  const periodH = 10 * fs;
  const energyH = model.hasEnergy ? 10 * fs : 0;
  const rowH = periodH + nSym * lane + energyH + 8;
  const w = labelW + model.axisDays * cell + 40 * fs; // room for the "+N" marker
  const ticks = Array.from({ length: model.axisDays }, (_, c) => ({ c, n: align === 'start' ? c + 1 : model.axisDays - c })).filter(({ n }) => n % 7 === 0 || (align === 'start' && n === 1));
  const fill = (h: Hue) => t.c[h];
  const font = 10 * fs;

  return (
    <Card testID="stacked-history" style={{ gap: 12 }}>
      <Chips testIDPrefix="stack-align" value={align} onChange={setAlign} options={[{ value: 'start', label: tr('insights.stack.alignStart') }, { value: 'next', label: tr('insights.stack.alignNext') }]} />
      {options.length ? (
        <View style={{ gap: 6 }}>
          <Text variant="caption" color="textSecondary">{tr('insights.stack.symptomsLabel')}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
            {options.map((code) => {
              const slot = chosen.indexOf(code);
              const on = slot >= 0;
              const name = tr(`symptom.${code}`, { defaultValue: code });
              return (
                <Pressable key={code} testID={`stack-symptom-${code}`} accessibilityRole="checkbox" accessibilityLabel={name} accessibilityState={{ checked: on }} aria-checked={on} onPress={() => toggle(code)}
                  style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: 999, flexDirection: 'row', alignItems: 'center', gap: 6, backgroundColor: on ? t.c.accentSoft : t.chipBg, borderWidth: 1.5, borderColor: on ? t.c.accent : 'transparent' }}>
                  {on ? <Svg width={14} height={14}><Mark slot={slot} cx={7} cy={7} r={5} fill={fill(HUES[slot] as Hue)} /></Svg> : null}
                  <Text variant="bodySmall" color={on ? 'onAccentSoft' : 'textPrimary'} style={{ fontWeight: on ? '600' : '400' }}>{name}</Text>
                </Pressable>
              );
            })}
          </View>
        </View>
      ) : <Text variant="bodySmall" color="textSecondary" testID="stack-no-symptoms">{tr('insights.stack.noSymptoms')}</Text>}

      <ScrollView horizontal showsHorizontalScrollIndicator testID="stack-scroll" accessibilityLabel={tr('insights.stack.chartLabel')}>
        <View style={{ width: w }}>
          <Svg width={w} height={font + 10} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <SvgText x={0} y={font} fontSize={font} fill={t.c.textSecondary}>{align === 'start' ? tr('insights.stack.axisStart') : tr('insights.stack.axisNext')}</SvgText>
          </Svg>
          <Svg width={w} height={font + 6} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            {ticks.map(({ c, n }) => {
              return <SvgText key={`t${n}`} x={labelW + c * cell + cell / 2} y={font} fontSize={font} fill={t.c.textSecondary} textAnchor="middle">{n}</SvgText>;
            })}
          </Svg>
          {model.rows.map((r) => {
            const x = (c: number) => labelW + c * cell;
            const end = x(r.startCol + r.shownDays);
            const symY = (slot: number) => periodH + 4 + slot * lane + lane / 2;
            const enY = (lv: number) => periodH + 4 + nSym * lane + energyH - 1 - ((lv - 1) / 4) * (energyH - 3);
            return (
              <View key={r.id} testID={`stack-row-${r.id}`} accessible accessibilityRole="image" accessibilityLabel={rowSummary(r, tr as never)} style={{ opacity: r.setAside ? 0.45 : 1 }}>
                <Svg width={w} height={rowH}>
                  <SvgText x={0} y={font + 1} fontSize={font} fill={t.c.textPrimary}>{formatDay(r.startISO)}</SvgText>
                  {r.setAside ? <SvgText x={0} y={font * 2.3} fontSize={font * 0.9} fill={t.c.textSecondary}>{tr(`insights.quality.${r.quality}`)}</SvgText> : null}
                  <Line x1={x(r.startCol)} x2={end} y1={periodH / 2} y2={periodH / 2} stroke={t.c.border} strokeWidth={1} />
                  {r.period.map((c) => <Rect key={`p${c}`} x={x(c) + 0.5} y={0} width={cell - 1} height={periodH} rx={2} fill={t.c.period} />)}
                  {r.spotting.map((c) => <Circle key={`s${c}`} cx={x(c) + cell / 2} cy={periodH / 2} r={2.5 * fs} fill={t.c.period} />)}
                  {!r.current && r.hiddenSide === 'end' && !r.hiddenDays ? <Line x1={end} x2={end} y1={0} y2={periodH} stroke={t.c.period} strokeWidth={2} /> : null}
                  {r.symptoms.map((s) => s.cols.map((c) => <Mark key={`${s.code}${c}`} slot={s.slot} cx={x(c) + cell / 2} cy={symY(s.slot)} r={3 * fs} fill={fill(HUES[s.slot] as Hue)} />))}
                  {r.energy.length > 1 ? <Polyline points={r.energy.map((e) => `${x(e.col) + cell / 2},${enY(e.level)}`).join(' ')} fill="none" stroke={t.c.success} strokeWidth={1.5} /> : null}
                  {r.energy.length === 1 ? <Circle cx={x((r.energy[0] as { col: number }).col) + cell / 2} cy={enY((r.energy[0] as { level: number }).level)} r={1.5} fill={t.c.success} /> : null}
                  {r.hiddenDays ? <SvgText x={r.hiddenSide === 'end' ? end + 4 : x(r.startCol) - 0} y={periodH - 1} fontSize={font} fill={t.c.textSecondary} textAnchor={r.hiddenSide === 'end' ? 'start' : 'end'}>{tr('insights.stack.more', { n: r.hiddenDays })}</SvgText> : null}
                </Svg>
              </View>
            );
          })}
        </View>
      </ScrollView>

      {/* the key: the same shapes as the chart, so no meaning rests on colour */}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }} testID="stack-legend">
        <Text variant="caption" color="textSecondary">▮ {tr('insights.stack.legendPeriod')}</Text>
        <Text variant="caption" color="textSecondary">• {tr('insights.stack.legendSpotting')}</Text>
        {model.hasEnergy ? <Text variant="caption" color="textSecondary">╱ {tr('insights.stack.legendEnergy')}</Text> : null}
      </View>
      {align === 'next' ? <Text variant="caption" color="textSecondary">{tr('insights.stack.openNote')}</Text> : null}
      <Text variant="caption" color="textSecondary">{tr('insights.pattern.symptomsNote')}</Text>
    </Card>
  );
}
