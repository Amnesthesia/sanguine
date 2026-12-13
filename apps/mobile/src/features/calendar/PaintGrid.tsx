// The drag that paints period days across the month grid (P8-52). Only while editing: the month swipe is off then, so a horizontal drag paints
// instead of turning the page, and a vertical one still scrolls until it has started painting. Not editing: the pan is off and the grid is untouched.
import { type ReactNode, useRef } from 'react';
import { View } from 'react-native';
import { Gesture, GestureDetector } from 'react-native-gesture-handler';
import { cellIndexAt } from './paintGrid';

export function PaintGrid({ enabled, count, rowGap, onStart, onMove, onEnd, children }: { enabled: boolean; count: number; rowGap: number; onStart: (i: number) => void; onMove: (i: number) => void; onEnd: () => void; children: ReactNode }) {
  const size = useRef({ width: 0, height: 0 });
  const at = (x: number, y: number) => cellIndexAt(x, y, { ...size.current, count, rowGap });
  const pan = Gesture.Pan()
    .runOnJS(true)
    .enabled(enabled)
    .activeOffsetX([-8, 8])
    .failOffsetY([-12, 12])
    // it begins where the finger went down, not where the 8 pt of travel ended
    .onStart((e) => { const i = at(e.x - e.translationX, e.y - e.translationY); if (i !== undefined) onStart(i); })
    .onUpdate((e) => { const i = at(e.x, e.y); if (i !== undefined) onMove(i); })
    .onFinalize(() => onEnd());
  return (
    <GestureDetector gesture={pan}>
      <View testID="cal-paint" onLayout={(e) => { size.current = { width: e.nativeEvent.layout.width, height: e.nativeEvent.layout.height }; }}>{children}</View>
    </GestureDetector>
  );
}
