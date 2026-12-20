import { type ConnectionStatus } from '@/features/connection';
import { fr } from '@/i18n';
import { RoundButton, ScreenHeader } from '@/shared/ui';
import { colors } from '@/themes';
import { StyleSheet, View } from 'react-native';
import { UserAvatar } from './UserAvatar';

type Props = {
  initials: string;
  photo: string | null;
  connection: ConnectionStatus;
  onMenu: () => void;
  onCamera: () => void;
  onNotifications: () => void;
  onProfile: () => void;
};

// En-tête de l'accueil : menu, appareil photo, notifications, avatar avec statut de connexion.
export function HomeHeader({ initials, photo, connection, onMenu, onCamera, onNotifications, onProfile }: Props) {
  return (
    <ScreenHeader
      title={fr.brand.name + ' ' + fr.brand.accent}
      compact
      onMenu={onMenu}
      menuLabel={fr.home.menu}
      right={
        <View style={styles.actions}>
          <RoundButton icon="camera-outline" label={fr.home.camera} onPress={onCamera} />
          <RoundButton icon="notifications-outline" label={fr.home.notifications} onPress={onNotifications} />
          <UserAvatar
            initials={initials}
            photo={photo}
            status={connection}
            label={`${fr.home.profile}. ${fr.connection[connection]}`}
            onPress={onProfile}
          />
        </View>
      }
    />
  );
}

const styles = StyleSheet.create({
  actions: { flexDirection: 'row', alignItems: 'center', gap: 8, backgroundColor: colors.primary },
});
