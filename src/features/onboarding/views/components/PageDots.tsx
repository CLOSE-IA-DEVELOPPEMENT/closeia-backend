import { fr } from '@/i18n';
import { colors } from '@/themes';
import { StyleSheet, View } from 'react-native';

type Props = { total: number; current: number };

// Points de pagination : la page courante est un trait bordeaux.
export function PageDots({ total, current }: Props) {
  return (
    <View
      style={styles.row}
      accessible
      accessibilityRole="progressbar"
      accessibilityLabel={fr.onboarding.pageOf(current + 1, total)}
    >
      {Array.from({ length: total }, (_, index) => (
        <View key={index} style={[styles.dot, index === current && styles.active]} />
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 6 },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.borderStrong },
  active: { width: 24, backgroundColor: colors.primary },
});
