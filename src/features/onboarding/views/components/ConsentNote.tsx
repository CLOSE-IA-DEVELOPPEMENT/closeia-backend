import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, radius, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { Alert, StyleSheet, View } from 'react-native';

// Rappel de l'acceptation des conditions, avec les deux liens vers les textes légaux.
export function ConsentNote() {
  const t = fr.onboarding.consent;
  const legal = fr.onboarding.legal;
  const open = (page: 'terms' | 'privacy') =>
    Alert.alert(legal[page].title, legal[page].body, [{ text: legal.close }]);

  return (
    <View style={styles.box}>
      <Ionicons name="shield-checkmark-outline" size={18} color={colors.primary} />
      <AppText variant="caption" style={styles.text}>
        {t.before}
        <AppText
          variant="link"
          accessibilityRole="link"
          style={styles.link}
          onPress={() => open('terms')}
        >
          {t.terms}
        </AppText>
        {t.middle}
        <AppText
          variant="link"
          accessibilityRole="link"
          style={styles.link}
          onPress={() => open('privacy')}
        >
          {t.privacy}
        </AppText>
        {t.after}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    flexDirection: 'row',
    alignItems: 'flex-start',
    gap: spacing.sm + 2,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  text: { flex: 1, fontSize: 12, lineHeight: 18 },
  link: { fontSize: 12, textDecorationLine: 'underline' },
});
