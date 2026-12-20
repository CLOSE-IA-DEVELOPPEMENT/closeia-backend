import { ConnectionDot, type ConnectionStatus } from '@/features/connection';
import { AppText } from '@/shared/ui';
import { colors } from '@/themes';
import { Image } from 'expo-image';
import { Pressable, StyleSheet, View } from 'react-native';

type Props = {
  initials: string;
  photo: string | null;
  status: ConnectionStatus;
  label: string;
  onPress: () => void;
  size?: number;
};

// Avatar (photo ou initiales sur jaune) avec le point de statut de connexion en bas à droite.
export function UserAvatar({ initials, photo, status, label, onPress, size = 44 }: Props) {
  return (
    <Pressable
      onPress={onPress}
      hitSlop={4}
      accessibilityRole="button"
      accessibilityLabel={label}
      style={{ width: size, height: size }}
    >
      <View style={[styles.circle, { width: size, height: size, borderRadius: size / 2 }]}>
        {photo ? (
          <Image source={{ uri: photo }} style={styles.photo} contentFit="cover" />
        ) : (
          <AppText style={styles.initials}>{initials}</AppText>
        )}
      </View>
      <View style={styles.dot}>
        <ConnectionDot status={status} size={14} />
      </View>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  circle: {
    backgroundColor: colors.proof,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  photo: { width: '100%', height: '100%' },
  initials: { fontSize: 15, fontWeight: '700', color: colors.primary },
  dot: { position: 'absolute', right: -2, bottom: -2 },
});
