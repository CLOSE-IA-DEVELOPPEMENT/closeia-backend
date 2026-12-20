import { fr } from '@/i18n';
import { colors, radius, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Screen } from './Screen';
import { ScreenHeader } from './ScreenHeader';

// Écran provisoire pour les destinations pas encore réalisées.
export function ComingSoonScreen({ title }: { title?: string }) {
  const router = useRouter();
  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace('/home');
  };

  return (
    <Screen edges={['bottom', 'left', 'right']}>
      <ScreenHeader
        title={title || fr.comingSoon.title}
        onBack={goBack}
        backLabel={fr.comingSoon.back}
        compact
      />
      <View style={styles.body}>
        <View style={styles.iconBox}>
          <Ionicons name="construct-outline" size={30} color={colors.primary} />
        </View>
        <AppText variant="button">{fr.comingSoon.title}</AppText>
        <AppText variant="body">{fr.comingSoon.message}</AppText>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.xl,
    paddingBottom: spacing.xxl,
  },
  iconBox: {
    width: 64,
    height: 64,
    borderRadius: radius.md,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
    marginBottom: spacing.sm,
  },
});
