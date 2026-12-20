import { colors, connectionColors } from '@/themes';
import { StyleSheet, View } from 'react-native';
import type { ConnectionStatus } from '../../models/connection.type';

// Point de couleur à poser sur l'avatar (contour blanc). Le texte reste porté par ConnectionBadge.
export function ConnectionDot({ status, size = 12 }: { status: ConnectionStatus; size?: number }) {
  return (
    <View
      accessible={false}
      importantForAccessibility="no"
      style={[
        styles.dot,
        { width: size, height: size, borderRadius: size / 2, backgroundColor: connectionColors[status] },
      ]}
    />
  );
}

const styles = StyleSheet.create({
  dot: { borderWidth: 2, borderColor: colors.white },
});
