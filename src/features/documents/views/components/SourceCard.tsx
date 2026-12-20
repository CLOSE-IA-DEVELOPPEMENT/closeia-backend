import { AppText } from '@/shared/ui';
import { colors, radius, softShadow, spacing, typography } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

type IconName = keyof typeof Ionicons.glyphMap;

type Props = {
  icon: IconName;
  iconColor: string;
  tileColor: string;
  title: string;
  description: string;
  onPress: () => void;
};

export function SourceCard({ icon, iconColor, tileColor, title, description, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${title}. ${description}`}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
    >
      <View style={[styles.tile, { backgroundColor: tileColor }]}>
        <Ionicons name={icon} size={30} color={iconColor} />
      </View>
      <View style={styles.texts}>
        <AppText variant="button" style={styles.title}>
          {title}
        </AppText>
        <AppText variant="caption">{description}</AppText>
      </View>
      <Ionicons name="chevron-forward" size={22} color={colors.iconInactive} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
    ...softShadow,
  },
  pressed: { backgroundColor: colors.background },
  tile: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  texts: { flex: 1, gap: 2 },
  title: { fontWeight: typography.weight.semibold, color: colors.primaryPressed },
});