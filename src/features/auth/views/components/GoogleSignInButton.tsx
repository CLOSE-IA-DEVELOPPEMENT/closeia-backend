import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, radius, spacing } from '@/themes';
import { ActivityIndicator, Pressable, StyleSheet, View } from 'react-native';
import { GoogleLogo } from './GoogleLogo';

type Props = {
  onPress: () => void;
  loading?: boolean;
  disabled?: boolean;
};

export function GoogleSignInButton({ onPress, loading = false, disabled = false }: Props) {
  const inactive = disabled || loading;

  return (
    <Pressable
      onPress={onPress}
      disabled={inactive}
      accessibilityRole="button"
      accessibilityLabel={fr.login.googleButton}
      accessibilityState={{ disabled: inactive, busy: loading }}
      style={({ pressed }) => [styles.button, pressed && styles.pressed, inactive && styles.inactive]}
    >
      <View style={styles.content}>
        {loading ? <ActivityIndicator color={colors.primary} /> : <GoogleLogo size={20} />}
        <AppText variant="button" style={styles.label}>
          {fr.login.googleButton}
        </AppText>
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  button: {
    width: '100%',
    minHeight: 56,
    borderRadius: radius.pill,
    borderWidth: 1.5,
    borderColor: colors.primary,
    backgroundColor: colors.white,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  pressed: { backgroundColor: colors.background },
  label: { color: colors.primary },
  inactive: { opacity: 0.75 },
  content: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm + 4 },
});