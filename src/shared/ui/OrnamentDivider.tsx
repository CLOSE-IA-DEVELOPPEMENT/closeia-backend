import { colors } from '@/themes';
import { StyleSheet, View } from 'react-native';

export function OrnamentDivider() {
  return (
    <View style={styles.row} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.line} />
      <View style={styles.dot} />
      <View style={styles.line} />
    </View>
  );
}

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', gap: 8 },
  line: { width: 56, height: 1, backgroundColor: colors.borderStrong },
  dot: { width: 5, height: 5, borderRadius: 3, backgroundColor: colors.accent },
});
