import { fr } from '@/i18n';
import { AppText, Logo } from '@/shared/ui';
import { colors, spacing } from '@/themes';
import { Pressable, StyleSheet, View } from 'react-native';

type Props = { showSkip: boolean; onSkip: () => void };

// En-tête des pages de présentation : petit logo, nom et « Passer ».
export function OnboardingHeader({ showSkip, onSkip }: Props) {
  return (
    <View style={styles.row}>
      <View style={styles.brand}>
        <Logo size={26} />
        <AppText style={styles.name}>
          {fr.brand.name} <AppText style={styles.accent}>{fr.brand.accent}</AppText>
        </AppText>
      </View>
      {showSkip ? (
        <Pressable onPress={onSkip} hitSlop={12} accessibilityRole="button" accessibilityLabel={fr.onboarding.skip}>
          <AppText variant="link" style={styles.skip}>
            {fr.onboarding.skip}
          </AppText>
        </Pressable>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    minHeight: 48,
  },
  brand: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { fontSize: 16, fontWeight: '700', color: colors.primary },
  accent: { fontSize: 16, fontWeight: '700', color: colors.accent },
  skip: { fontSize: 14 },
});
