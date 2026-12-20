import { LoginScreen, useAuth } from '@/features/auth';
import { Redirect } from 'expo-router';

export default function LoginRoute() {
  const { user, isReady } = useAuth();

  if (!isReady) return null;
  if (user) return <Redirect href="/home" />;
  return <LoginScreen />;
}