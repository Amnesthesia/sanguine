import type { ReactNode } from 'react';
import { View, type ViewProps } from 'react-native';
import Animated from 'react-native-reanimated';
import { useTheme } from '@/theme';
import { useEnterCard, useListLayout } from './motion';

/** Opaque content card with the shared soft elevation. `enter`: the card's place in its screen (0 first); it then rises in once when it first appears, staggered by
 *  that place, and glides when its own height changes (P8-53). Without it, a plain View. */
export function Card({ children, style, edge, enter, ...rest }: ViewProps & { children: ReactNode; edge?: string; enter?: number }) {
  const t = useTheme();
  const entering = useEnterCard(enter ?? 0);
  const layout = useListLayout();
  const Root = enter === undefined ? View : Animated.View;
  return (
    <Root
      {...(enter === undefined ? {} : { entering, layout })}
      {...rest}
      style={[
        { backgroundColor: t.cardBg, borderRadius: t.radius.card, padding: 16, gap: 4 },
        t.elevation.card,
        edge ? { borderLeftWidth: 4, borderLeftColor: edge } : null,
        style,
      ]}>
      {children}
    </Root>
  );
}
