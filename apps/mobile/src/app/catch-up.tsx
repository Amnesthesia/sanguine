import { View } from 'react-native';
import { CatchUpSheet } from '@/features/today/CatchUpSheet';

export default function CatchUp() {
  return <View testID="route-catch-up" style={{ flex: 1 }}><CatchUpSheet /></View>;
}
