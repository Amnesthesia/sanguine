// "Learning your cycle · 1 of 2 cycles" under the dial (P8-50): a bar that fills as valid cycles are logged, until the engine's top count, then gone.
import type { Prediction } from '@sanguine/engine';
import { useTranslation } from 'react-i18next';
import { View } from 'react-native';
import { Progress } from '@/ui/Progress';
import { Text } from '@/ui/Text';
import { learningStage } from './learningStage';

export function LearningStage({ prediction, hasCycles }: { prediction: Prediction | undefined; hasCycles: boolean }) {
  const { t } = useTranslation();
  const s = learningStage(prediction, hasCycles);
  if (!s) return null;
  return (
    <View testID="learning-stage" style={{ gap: 6 }}>
      <Progress testID="learning-bar" label={t(`learning.${s.stage}`, { n: s.n, of: s.of })} done={s.n} total={s.of} />
      {s.stage === 'learning' ? <Text variant="caption" color="textOnGlass" testID="learning-hint">{t('learning.hint')}</Text> : null}
    </View>
  );
}
