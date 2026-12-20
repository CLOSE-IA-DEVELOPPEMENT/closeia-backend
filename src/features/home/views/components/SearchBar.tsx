import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, radius, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet } from 'react-native';

// Barre de recherche : toute la barre ouvre l'écran Recherche.
export function SearchBar({ onPress }: { onPress: () => void }) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="search"
      accessibilityLabel={fr.home.searchLabel}
      style={({ pressed }) => [styles.bar, pressed && styles.pressed]}
    >
      <Ionicons name="search-outline" size={20} color={colors.primary} />
      <AppText variant="body" style={styles.placeholder} numberOfLines={1}>
        {fr.home.searchPlaceholder}
      </AppText>
      <Ionicons name="options-outline" size={20} color={colors.primary} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    minHeight: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  placeholder: { flex: 1, textAlign: 'left', color: colors.textSecondary },
  pressed: { opacity: 0.85 },
});
