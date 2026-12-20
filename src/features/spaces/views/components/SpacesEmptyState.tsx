import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, palette, spacing } from '@/themes';
import { StyleSheet, View } from 'react-native';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

// L'école n'a encore publié aucun espace : l'utilisateur n'a rien à faire, il attend.
export function SpacesEmptyState() {
  return (
    <View style={styles.container}>
      <Svg style={styles.waves} height={110} width="100%" viewBox="0 0 390 110" preserveAspectRatio="none">
        <Path d="M0 40C60 10 130 10 200 34C270 58 330 52 390 28V110H0Z" fill={palette.sable} />
        <Path d="M0 70C70 44 140 50 210 68C280 86 340 80 390 62V110H0Z" fill={colors.peach} />
      </Svg>

      <View style={styles.content}>
        <View style={styles.disc} accessible={false} importantForAccessibility="no-hide-descendants">
          <Svg width={72} height={64} viewBox="0 0 72 64">
            <Rect x={6} y={4} width={24} height={12} rx={4} fill={colors.primary} />
            <Rect x={6} y={10} width={60} height={42} rx={6} fill={colors.primary} />
            <Rect x={14} y={16} width={44} height={26} rx={3} fill={colors.white} opacity={0.92} />
            <Rect x={4} y={24} width={64} height={34} rx={7} fill={colors.accent} />
            <Rect x={22} y={39} width={20} height={4} rx={2} fill={colors.white} />
            <Circle cx={53} cy={41} r={3} fill={colors.proof} />
          </Svg>
        </View>

        <AppText accessibilityRole="header" style={styles.title}>
          {fr.spaces.emptyTitle}
        </AppText>
        <AppText variant="body" style={styles.message}>
          {fr.spaces.emptyMessage}
        </AppText>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { flex: 1 },
  waves: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  content: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  disc: {
    width: 124,
    height: 124,
    borderRadius: 62,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.md,
  },
  title: {
    maxWidth: 240,
    fontSize: 20,
    lineHeight: 26,
    fontWeight: '700',
    color: colors.primary,
    textAlign: 'center',
  },
  message: { maxWidth: 300 },
});