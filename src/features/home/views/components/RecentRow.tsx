import { fr } from '@/i18n';
import { spaceDetailsLine, type Space } from '@/features/spaces';
import { AppText, Card } from '@/shared/ui';
import { colors, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

type Props = {
  space: Space;
  tone: keyof typeof colors.folder;
  onPress: () => void;
};

// Ligne « Reprendre rapidement » : un espace récent.
export function RecentRow({ space, tone, onPress }: Props) {
  const palette = colors.folder[tone];
   const details = spaceDetailsLine(space);

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${space.name}. ${details}`}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <View style={[styles.tile, { backgroundColor: palette.tile }]}>
          <Ionicons name="folder-open-outline" size={22} color={palette.icon} />
        </View>
        <View style={styles.texts}>
          <AppText variant="button" numberOfLines={1} style={styles.name}>
            {space.name}
          </AppText>
          <AppText variant="caption" numberOfLines={1}>
            {details}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={20} color={colors.iconInactive} />
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.9 },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md, borderRadius: 20 },
  tile: { width: 44, height: 44, borderRadius: 14, alignItems: 'center', justifyContent: 'center' },
  texts: { flex: 1, gap: 2 },
  name: { color: colors.primaryPressed },
});
