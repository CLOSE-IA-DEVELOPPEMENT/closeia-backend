import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, radius, softShadow, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

function Marker({ n }: { n: string }) {
  return <AppText style={styles.marker}> [{n}] </AppText>;
}

// Page 2 : une réponse avec ses marqueurs de citation [1] [2] et la source associée.
export function AnswerPreview() {
  const t = fr.onboarding.preview;
  return (
    <View style={styles.wrap} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={styles.answer}>
        <View style={styles.head}>
          <View style={styles.avatar}>
            <Ionicons name="chatbubble-outline" size={14} color={colors.white} />
          </View>
          <View style={styles.bar} />
        </View>
        <AppText style={styles.text}>
          {t.answerBefore}
          <Marker n="1" />
          {t.answerMiddle}
          <Marker n="2" />
          {t.answerAfter}
        </AppText>
        <View style={[styles.bar, styles.fullBar]} />
        <View style={[styles.bar, styles.fullBar, { width: '70%' }]} />
      </View>

      <View style={styles.source}>
        <View style={styles.tile}>
          <Ionicons name="document-text-outline" size={20} color={colors.primary} />
        </View>
        <View style={styles.sourceTexts}>
          <AppText style={styles.sourceLabel}>{t.sourceLabel}</AppText>
          <AppText style={styles.sourceFile} numberOfLines={1}>
            {t.sourceFile}
          </AppText>
        </View>
        <Ionicons name="chevron-forward" size={18} color={colors.textSecondary} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 300, gap: spacing.sm },
  answer: {
    gap: spacing.sm,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...softShadow,
  },
  head: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  avatar: {
    width: 26,
    height: 26,
    borderRadius: 13,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
  },
  bar: { height: 6, width: 90, borderRadius: 3, backgroundColor: colors.peach },
  fullBar: { width: '100%' },
  text: { fontSize: 13, lineHeight: 20, color: colors.textPrimary },
  marker: {
    fontSize: 12,
    fontWeight: '700',
    color: colors.onAccent,
    backgroundColor: colors.proof,
  },
  source: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm + 4,
    padding: spacing.sm + 4,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...softShadow,
  },
  tile: {
    width: 36,
    height: 36,
    borderRadius: 10,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
  },
  sourceTexts: { flex: 1 },
  sourceLabel: { fontSize: 10, fontWeight: '700', color: colors.primary, letterSpacing: 0.4 },
  sourceFile: { fontSize: 14, fontWeight: '600', color: colors.textPrimary },
});
