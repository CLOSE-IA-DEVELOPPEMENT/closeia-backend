import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { connectionColors } from '@/themes';
import { StyleSheet, View } from 'react-native';
import type { ConnectionStatus } from '../../models/connection.type';

const TONES: Record<ConnectionStatus, { text: string; background: string }> = {
  stable: { text: '#1B5E20', background: '#E3F4E1' },
  unstable: { text: '#8A4B00', background: '#FFE0B2' },
  offline: { text: '#B3261E', background: '#FDE7E4' },
};

// Pastille « Connexion stable / instable » ou « Hors ligne » : point de couleur + texte.
export function ConnectionBadge({ status }: { status: ConnectionStatus }) {
  const tone = TONES[status];
  const label = fr.connection[status];
  return (
    <View style={[styles.badge, { backgroundColor: tone.background }]} accessible accessibilityLabel={label}>
      <View style={[styles.dot, { backgroundColor: connectionColors[status] }]} />
      <AppText variant="caption" style={{ color: tone.text, fontWeight: '600' }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: 999,
  },
  dot: { width: 8, height: 8, borderRadius: 4 },
});
