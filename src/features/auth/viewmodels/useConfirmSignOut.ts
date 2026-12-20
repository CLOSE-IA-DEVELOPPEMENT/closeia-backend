import { fr } from '@/i18n';
import { Alert } from 'react-native';
import { useAuth } from './AuthContext';

// Demande confirmation puis déconnecte (en attendant l'écran « Menu latéral »).
export function useConfirmSignOut() {
  const { signOut } = useAuth();
  return () =>
    Alert.alert(fr.spaces.signOutTitle, fr.spaces.signOutMessage, [
      { text: fr.spaces.cancel, style: 'cancel' },
      { text: fr.spaces.signOutAction, style: 'destructive', onPress: signOut },
    ]);
}
