import { AppText, TAB_BAR_TOTAL_HEIGHT } from '@/shared/ui';
import { colors, radius, spacing, typography } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

type IconName = ComponentProps<typeof Ionicons>['name'];

type Props = {
  label: string;
  icon: IconName;
  onPress: () => void;
  disabled?: boolean;
  // Écrans avec barre d'onglets : le bouton se pose au-dessus d'elle.
  aboveTabBar?: boolean;
};

// Bouton pilule orange (texte bordeaux très foncé), ancré en bas à droite (« + Nouvel espace », « + Importer »).
export function FloatingButton({ label, icon, onPress, disabled = false, aboveTabBar = false }: Props) {
  const insets = useSafeAreaInsets();
  return (
    <Pressable
      onPress={onPress}
      disabled={disabled}
      accessibilityRole="button"
      accessibilityLabel={label}
      accessibilityState={{ disabled }}
      style={({ pressed }) => [
        styles.button,
        {
          bottom: aboveTabBar
            ? insets.bottom + TAB_BAR_TOTAL_HEIGHT + spacing.sm
            : Math.max(insets.bottom, spacing.md) + spacing.md,
        },
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Ionicons name={icon} size={20} color={colors.onAccent} />
      <AppText style={styles.label}>{label}</AppText>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    position: 'absolute',
    right: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    height: 52,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    shadowColor: colors.accent,
    shadowOpacity: 0.3,
    shadowRadius: 14,
    shadowOffset: { width: 0, height: 6 },
    elevation: 6,
  },
  pressed: { opacity: 0.9 },
  disabled: { opacity: 0.6 },
  label: {
    fontSize: typography.size.button,
    fontWeight: typography.weight.semibold,
    color: colors.onAccent,
  },
});
