import { fr } from '@/i18n';
import { AppText, BrandHeader, Screen } from '@/shared/ui';
import { colors, spacing } from '@/themes';
import { Animated, StyleSheet, View } from 'react-native';
import { useSplashViewModel } from '../../viewmodels/useSplashViewModel';

// Écran de démarrage (affiché 1 à 2 secondes, avant la présentation ou la connexion).
export function SplashScreen() {
  const { progress } = useSplashViewModel();
  const width = progress.interpolate({ inputRange: [0, 1], outputRange: ['0%', '100%'] });

  return (
    <Screen background="splash">
      <View style={styles.center}>
        <BrandHeader logoSize={72} logoDisc="white" large />
      </View>
      <View style={styles.loading} accessibilityRole="progressbar" accessibilityLabel={fr.splash.loading}>
        <View style={styles.track}>
          <Animated.View style={[styles.fill, { width }]} />
        </View>
        <AppText variant="caption" style={styles.label}>
          {fr.splash.loading}
        </AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  center: { flex: 1, alignItems: 'center', justifyContent: 'center' },
  loading: { alignItems: 'center', gap: spacing.sm, paddingBottom: 150 },
  track: {
    width: 126,
    height: 5,
    borderRadius: 3,
    backgroundColor: colors.peach,
    overflow: 'hidden',
  },
  fill: { height: '100%', borderRadius: 3, backgroundColor: colors.accent },
  label: { color: colors.textSecondary },
});
