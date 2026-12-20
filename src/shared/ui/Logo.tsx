import { colors, softShadow } from '@/themes';
import { Image, View } from 'react-native';
import Svg, { Defs, RadialGradient, Rect, Stop } from 'react-native-svg';

type Props = {
  size?: number;
  // Disque derrière le logo : « peach » (connexion) ou « white » (démarrage).
  disc?: 'peach' | 'white';
};

export function Logo({ size = 76, disc }: Props) {
  const box = disc ? size * 1.55 : size;
  const glow = box * 2.2;
  const offset = -(glow - box) / 2;

  return (
    <View style={{ width: box, height: box, alignItems: 'center', justifyContent: 'center' }}>
      <Svg
        width={glow}
        height={glow}
        pointerEvents="none"
        style={{ position: 'absolute', left: offset, top: offset }}
      >
        <Defs>
          <RadialGradient id="logoGlow" cx="50%" cy="50%" rx="50%" ry="50%">
            <Stop offset="0" stopColor={colors.glow} stopOpacity={0.22} />
            <Stop offset="0.6" stopColor={colors.glow} stopOpacity={0.08} />
            <Stop offset="1" stopColor={colors.glow} stopOpacity={0} />
          </RadialGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#logoGlow)" />
      </Svg>
      {disc ? (
        <View
          style={[
            {
              position: 'absolute',
              width: box,
              height: box,
              borderRadius: box / 2,
              backgroundColor: disc === 'peach' ? colors.peach : colors.surface,
            },
            disc === 'white' ? softShadow : null,
          ]}
        />
      ) : null}
      <Image
        source={require('../../../assets/images/logo-icon.png')}
        style={{ width: size, height: size }}
        resizeMode="contain"
        accessibilityLabel="Logo Close IA"
      />
    </View>
  );
}
