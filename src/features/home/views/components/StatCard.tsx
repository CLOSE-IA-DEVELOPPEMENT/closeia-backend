import { fr } from '@/i18n';
import { AppText, Card } from '@/shared/ui';
import { colors, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';

type Props = {
  icon: keyof typeof Ionicons.glyphMap;
  iconColor?: string;
  value: number;
  label: string;
  onPress: () => void;
};

// Bloc de chiffre clé : sert aussi de raccourci vers l'écran correspondant.
export function StatCard({ icon, iconColor = colors.primary, value, label, onPress }: Props) {
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={fr.home.statLabel(value, label)}
      style={({ pressed }) => [styles.pressable, pressed && styles.pressed]}
    >
      <Card style={styles.card}>
        <View style={styles.iconCircle}>
          <Ionicons name={icon} size={18} color={iconColor} />
        </View>
        <AppText style={styles.value}>{value}</AppText>
        <AppText variant="caption" numberOfLines={1}>
          {label}
        </AppText>
      </Card>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  pressable: { flex: 1 },
  pressed: { opacity: 0.9 },
  card: { padding: spacing.md, gap: 4, borderRadius: 20 },
  iconCircle: {
    width: 34,
    height: 34,
    borderRadius: 17,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: 2,
  },
  value: { fontSize: 28, fontWeight: '700', color: colors.primary, lineHeight: 36 },
});
