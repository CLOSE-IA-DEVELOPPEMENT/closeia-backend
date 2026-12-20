import { colors, radius, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { StatusBar } from 'expo-status-bar';
import type { ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';

type Props = {
  title: string;
  subtitle?: string;
  onBack?: () => void;
  backLabel?: string;
  onMenu?: () => void;
  menuLabel?: string;
  right?: ReactNode;
  align?: 'start' | 'center';
  // Titre de détail : 22 px / 600 au lieu de 24 px / 700.
  compact?: boolean;
  // Contenu sous le titre (par exemple une pastille).
  children?: ReactNode;
};

// Bande bordeaux des écrans principaux et de détail (coins du bas arrondis, titre blanc).
export function ScreenHeader({
  title,
  subtitle,
  onBack,
  backLabel,
  onMenu,
  menuLabel,
  right,
  align = 'start',
  compact = false,
  children,
}: Props) {
  const insets = useSafeAreaInsets();
  const hasLeft = Boolean(onBack || onMenu);
  const centered = align === 'center';

  return (
    <View style={[styles.band, { paddingTop: insets.top + spacing.sm }]}>
      <StatusBar style="light" />
      <View style={styles.row}>
        {onBack ? (
          <RoundButton icon="arrow-back" label={backLabel} onPress={onBack} />
        ) : onMenu ? (
          <RoundButton icon="menu" label={menuLabel} onPress={onMenu} />
        ) : null}

        <View style={[styles.titles, centered && styles.titlesCentered]}>
          <AppText
            variant="title"
            accessibilityRole="header"
            numberOfLines={centered ? 2 : 1}
            style={[styles.title, compact && styles.titleCompact, centered && styles.textCentered]}
          >
            {title}
          </AppText>
          {subtitle ? (
            <AppText variant="caption" style={[styles.subtitle, centered && styles.textCentered]}>
              {subtitle}
            </AppText>
          ) : null}
        </View>

        {right ?? (centered && hasLeft ? <View style={styles.spacer} /> : null)}
      </View>
      {children}
    </View>
  );
}

export function RoundButton({
  icon,
  label,
  onPress,
}: {
  icon: keyof typeof Ionicons.glyphMap;
  label?: string;
  onPress: () => void;
}) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={6}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={({ pressed }) => [styles.round, pressed && styles.pressed]}
    >
      <Ionicons name={icon} size={24} color={colors.white} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  band: {
    backgroundColor: colors.primary,
    borderBottomLeftRadius: radius.band,
    borderBottomRightRadius: radius.band,
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
    gap: spacing.md,
  },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  round: {
    width: 44,
    height: 44,
    borderRadius: 22,
    alignItems: 'center',
    justifyContent: 'center',
    backgroundColor: 'rgba(255, 255, 255, 0.18)',
  },
  pressed: { opacity: 0.8 },
  spacer: { width: 44, height: 44 },
  titles: { flex: 1, gap: 2 },
  titlesCentered: { alignItems: 'center' },
  title: { fontSize: 24, color: colors.white },
  titleCompact: { fontSize: 22, fontWeight: '600' },
  textCentered: { textAlign: 'center' },
  subtitle: { color: colors.peach },
});
