// Your year in Sanguine (P8-59): the paged look back. Opened from the Today card and from Insights.
import { useLocalSearchParams } from 'expo-router';
import { useTranslation } from 'react-i18next';
import { YearPages } from '@/features/year/YearPages';
import { useYearModel } from '@/features/year/YearCard';
import { reviewYear } from '@/features/year/yearModel';
import { useApp } from '@/state/app';
import { SubScreen } from '@/ui/SubScreen';

export default function YearScreen() {
  const { t } = useTranslation();
  const { today } = useApp();
  const p = useLocalSearchParams<{ year?: string }>();
  const year = Number(p.year) || reviewYear(today);
  const model = useYearModel(year);
  return (
    <SubScreen testID="screen-year" backTestID="year-back" title={t('year.screenTitle', { year })}>
      {model ? <YearPages model={model} /> : null}
    </SubScreen>
  );
}
