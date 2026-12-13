// The year in review pages (P8-59): a horizontal paged view, one summary per page. A page's content enters when she arrives on it (the motion
// module: it rises in, or cross-fades under Reduce Motion), and its numeral rolls up from 0. Each page is one accessible element read as a summary;
// the page buttons and dots carry labels. Sharing is not built (the owner has not chosen): a share action would sit in `footer` below.
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { type LayoutChangeEvent, type NativeScrollEvent, type NativeSyntheticEvent, ScrollView, View } from 'react-native';
import { useTheme } from '@/theme';
import { Card } from '@/ui/Card';
import { haptic } from '@/ui/haptics';
import { PressScale, Roll } from '@/ui/motion';
import { Text } from '@/ui/Text';
import type { YearModel } from './yearModel';
import { type PageWords, pageWords, spokenPage } from './yearWords';

/** A numeral that rolls from 0 to `n` when its page opens. */
function RollingNumber({ n }: { n: string }) {
  const [shown, setShown] = useState('0');
  useEffect(() => { setShown(n); }, [n]);
  return <Roll id={shown}><Text tabular maxFontSizeMultiplier={1.3} style={{ fontSize: 72, lineHeight: 78, fontWeight: '700', letterSpacing: -1.5 }}>{shown}</Text></Roll>;
}

function Page({ words, label, testID }: { words: PageWords; label: string; testID: string }) {
  return (
    <Card enter={0} testID={testID} accessible accessibilityRole="summary" accessibilityLabel={label} style={{ gap: 12, minHeight: 280, justifyContent: 'center' }}>
      {words.title ? <Text variant="heading">{words.title}</Text> : null}
      {words.big ? <RollingNumber n={words.big} /> : null}
      {words.lines.map((l) => <Text key={l} variant={words.big ? 'body' : 'bodySmall'}>{l}</Text>)}
      {words.caption ? <Text variant="caption" color="textSecondary">{words.caption}</Text> : null}
    </Card>
  );
}

export function YearPages({ model, footer }: { model: YearModel; footer?: ReactNode }) {
  const t = useTheme();
  const { t: tr } = useTranslation();
  const ref = useRef<ScrollView>(null);
  const [width, setWidth] = useState(0);
  const [index, setIndex] = useState(0);
  const total = model.pages.length;
  const go = (i: number) => {
    const next = Math.min(Math.max(i, 0), total - 1);
    haptic('select');
    setIndex(next);
    ref.current?.scrollTo({ x: next * width, animated: true });
  };
  const onEnd = (e: NativeSyntheticEvent<NativeScrollEvent>) => { if (width > 0) setIndex(Math.min(Math.max(Math.round(e.nativeEvent.contentOffset.x / width), 0), total - 1)); };
  if (total === 0) return <Card testID="year-empty"><Text color="textSecondary">{tr('year.empty', { year: model.year })}</Text></Card>;
  return (
    <View style={{ gap: 12 }} testID="year-pages" onLayout={(e: LayoutChangeEvent) => setWidth(e.nativeEvent.layout.width)}>
      <Text variant="caption" color="textSecondary" accessibilityElementsHidden importantForAccessibility="no">{tr('year.pagesA11y', { year: model.year, total })}</Text>
      <ScrollView ref={ref} horizontal pagingEnabled showsHorizontalScrollIndicator={false} onMomentumScrollEnd={onEnd} accessibilityLabel={tr('year.pagesA11y', { year: model.year, total })}>
        {model.pages.map((p, i) => {
          const words = pageWords(p, model.year, tr);
          return (
            <View key={p.kind} style={{ width: width || '100%' }}>
              {i === index ? <Page testID={`year-page-${p.kind}`} words={words} label={`${tr('year.pageOf', { n: i + 1, total })}. ${spokenPage(words)}`} /> : null}
            </View>
          );
        })}
      </ScrollView>
      {total > 1 ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <PressScale testID="year-prev" accessibilityRole="button" accessibilityLabel={tr('year.prev')} disabled={index === 0} onPress={() => go(index - 1)} restingOpacity={index === 0 ? 0.4 : 1} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="heading">{'‹'}</Text>
          </PressScale>
          <View testID="year-dots" accessible accessibilityRole="progressbar" accessibilityLabel={tr('year.pageOf', { n: index + 1, total })} style={{ flexDirection: 'row', gap: 8 }}>
            {model.pages.map((p, i) => <View key={p.kind} style={{ width: i === index ? 20 : 8, height: 8, borderRadius: 4, backgroundColor: i === index ? t.c.accentFill : t.hairline }} />)}
          </View>
          <PressScale testID="year-next" accessibilityRole="button" accessibilityLabel={tr('year.next')} disabled={index === total - 1} onPress={() => go(index + 1)} restingOpacity={index === total - 1 ? 0.4 : 1} style={{ minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' }}>
            <Text variant="heading">{'›'}</Text>
          </PressScale>
        </View>
      ) : null}
      {footer}
    </View>
  );
}
