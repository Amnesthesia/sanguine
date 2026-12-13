import { View } from 'react-native';
import { useTheme } from '@/theme';
import { haptic } from './haptics';
import { PressScale, SelectFill } from './motion';
import { Text } from './Text';

/** Wrapping row of selectable chips (radio semantics). */
export function Chips<T extends string>({ options, value, onChange, testIDPrefix }: { options: Array<{ value: T; label: string }>; value: T | undefined; onChange: (v: T) => void; testIDPrefix?: string }) {
  const t = useTheme();
  return (
    <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
      {options.map((o) => {
        const on = o.value === value;
        return (
          <PressScale
            pop={on}
            key={o.value}
            testID={testIDPrefix ? `${testIDPrefix}-${o.value}` : undefined}
            accessibilityRole="radio"
            accessibilityLabel={o.label}
            aria-checked={on}
            aria-selected={on}
            accessibilityState={{ selected: on, checked: on }}
            onPress={() => { haptic('select'); onChange(o.value); }}
            style={{ minHeight: 44, paddingHorizontal: 16, borderRadius: 999, justifyContent: 'center', backgroundColor: t.chipBg, borderWidth: 1.5, borderColor: on ? t.c.accent : 'transparent' }}>
            <SelectFill on={on} color={t.c.accentSoft} />
            <Text variant="bodySmall" color={on ? 'onAccentSoft' : 'textPrimary'} style={{ fontWeight: on ? '600' : '400' }}>{o.label}</Text>
          </PressScale>
        );
      })}
    </View>
  );
}
