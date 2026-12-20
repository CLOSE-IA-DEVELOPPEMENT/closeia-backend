import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { spacing } from '@/themes';
import { Alert, Pressable, StyleSheet, View } from 'react-native';

export function ContactSchoolLink() {
  const handlePress = () => Alert.alert(fr.login.contactTitle, fr.login.contactMessage);

  return (
    <View style={styles.container}>
      <AppText variant="caption">{fr.login.noAccount}</AppText>
      <Pressable onPress={handlePress} accessibilityRole="link" hitSlop={8}>
        <AppText variant="link" style={styles.link}>
          {fr.login.contactSchool}
        </AppText>
      </Pressable>
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: spacing.xs },
  link: { textDecorationLine: 'underline' },
});