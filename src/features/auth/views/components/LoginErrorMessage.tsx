import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, radius, spacing } from '@/themes';
import { StyleSheet, View } from 'react-native';
import type { AuthErrorKind } from '../../models/auth.errors';

export function LoginErrorMessage({
  kind,
  detail,
}: {
  kind: AuthErrorKind;
  detail?: string;
}) {
  return (
    <View style={styles.box} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <AppText variant="caption" style={styles.text}>
        {fr.login.errors[kind]}
      </AppText>
      {__DEV__ && detail ? (
        <AppText variant="caption" style={styles.detail}>
          {detail}
        </AppText>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  box: {
    width: '100%',
    backgroundColor: colors.dangerSurface,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
    gap: spacing.xs,
  },
  text: { color: colors.danger, textAlign: 'center' },
  detail: { color: colors.danger, textAlign: 'center', fontSize: 11, opacity: 0.85 },
});
