import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, radius, spacing, statusColors } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { Pressable, StyleSheet, View } from 'react-native';
import type { SpacesErrorKind } from '../../models/space.type';

export function SpacesErrorBanner({ kind }: { kind: SpacesErrorKind }) {
  return (
    <View style={styles.banner} accessibilityRole="alert" accessibilityLiveRegion="polite">
      <Ionicons name="alert-circle" size={18} color={statusColors.danger.text} />
      <AppText variant="caption" style={styles.bannerText}>
        {fr.spaces.errors[kind]}
      </AppText>
    </View>
  );
}

export function SpacesErrorState({
  kind,
  onRetry,
}: {
  kind: SpacesErrorKind;
  onRetry: () => void;
}) {
  return (
    <View style={styles.container} accessibilityRole="alert">
      <View style={styles.iconBox}>
        <Ionicons
          name={kind === 'network' ? 'cloud-offline-outline' : 'alert-circle-outline'}
          size={32}
          color={statusColors.danger.text}
        />
      </View>
      <AppText variant="body" style={styles.message}>
        {fr.spaces.errors[kind]}
      </AppText>
      <Pressable
        onPress={onRetry}
        accessibilityRole="button"
        accessibilityLabel={fr.spaces.retry}
        style={({ pressed }) => [styles.button, pressed && styles.buttonPressed]}
      >
        <AppText variant="button" style={styles.buttonText}>
          {fr.spaces.retry}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  banner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.md,
    marginBottom: spacing.md,
    borderRadius: radius.md,
    backgroundColor: statusColors.danger.background,
    borderLeftWidth: 4,
    borderLeftColor: statusColors.danger.text,
  },
  bannerText: { flex: 1, color: statusColors.danger.text },
  container: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: statusColors.danger.background,
    alignItems: 'center',
    justifyContent: 'center',
  },
  message: { textAlign: 'center', color: colors.textSecondary },
  button: {
    minHeight: 48,
    paddingHorizontal: spacing.lg,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  buttonPressed: { opacity: 0.9 },
  buttonText: { color: colors.onAccent, fontWeight: '700' },
});
