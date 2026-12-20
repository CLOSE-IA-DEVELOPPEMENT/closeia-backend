import { useAuth } from '@/features/auth';
import { Redirect, Stack } from 'expo-router';

// Groupe de routes protégées : sans session, on revient à la connexion.
export default function MainLayout() {
  const { user, isReady } = useAuth();
  if (!isReady) return null;
  if (!user) return <Redirect href="/login" />;

  return <Stack screenOptions={{ headerShown: false }} />;
}
