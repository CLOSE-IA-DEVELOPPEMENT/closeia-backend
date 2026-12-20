import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { spacing } from '@/themes';
import { StyleSheet, View } from 'react-native';

export function WelcomeText() {
  return (
    <View style={styles.container}>
      <AppText variant="title">{fr.login.title}</AppText>
      <AppText variant="body">{fr.login.subtitle}</AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: spacing.sm },
});