import { colors, radius, softShadow, spacing } from '@/themes';
import { StyleSheet, View, ViewProps } from 'react-native';

// Carte : blanc chaud, coins arrondis, bordure sable, ombre douce teintée de bordeaux.
export function Card({ children, style, ...rest }: ViewProps) {
  return (
    <View style={[styles.card, style]} {...rest}>
      {children}
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    width: '100%',
    maxWidth: 400,
    alignSelf: 'center',
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    padding: spacing.lg,
    ...softShadow,
  },
});
