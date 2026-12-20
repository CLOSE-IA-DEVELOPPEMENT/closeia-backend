import { BrandHeader, Card, Screen } from '@/shared/ui';
import { spacing } from '@/themes';
import { StyleSheet, View } from 'react-native';
import { ContactSchoolLink } from '../components/ContactSchoolLink';
import { GoogleSignInButton } from '../components/GoogleSignInButton';
import { LoginErrorMessage } from '../components/LoginErrorMessage';
import { WelcomeText } from '../components/WelcomeText';
import { useLoginViewModel } from '../../viewmodels/useLoginViewModel';

export function LoginScreen() {
  const { isLoading, error, handleGoogleLogin } = useLoginViewModel();

  return (
    <Screen background="shapes" style={styles.container}>
      <Card style={styles.card}>
        <BrandHeader />
        <WelcomeText />
        <View style={styles.actions}>
          <GoogleSignInButton onPress={handleGoogleLogin} loading={isLoading} />
          {error && <LoginErrorMessage kind={error.kind} detail={error.detail} />}
          <ContactSchoolLink />
        </View>
      </Card>
    </Screen>
  );
}

const styles = StyleSheet.create({
  container: {
    justifyContent: 'center',
    paddingHorizontal: spacing.lg,
  },
  card: {
    alignItems: 'center',
    gap: spacing.lg,
    paddingVertical: spacing.xl,
  },
  actions: {
    width: '100%',
    alignItems: 'center',
    gap: spacing.md,
  },
});