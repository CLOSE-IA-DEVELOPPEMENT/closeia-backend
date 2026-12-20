import { colors } from '@/themes';
import { StyleSheet, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';

export type WaveVariant = 'login' | 'splash' | 'onboarding';

type Props = { variant?: WaveVariant };

// Vagues douces en haut et en bas de l'écran (démarrage, présentation, connexion).
export function BackgroundShapes({ variant = 'login' }: Props) {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg style={styles.top} height={150} width="100%" viewBox="0 0 390 150" preserveAspectRatio="none">
        <Top variant={variant} />
      </Svg>
      <Svg style={styles.bottom} height={150} width="100%" viewBox="0 0 390 150" preserveAspectRatio="none">
        <Bottom variant={variant} />
      </Svg>
    </View>
  );
}

function Top({ variant }: { variant: WaveVariant }) {
  if (variant === 'splash') {
    return (
      <>
        <Path d="M0 0H390V72C320 108 240 44 160 72C100 94 44 100 0 82Z" fill={colors.shapes.orange} />
        <Path
          d="M0 58C70 30 150 74 230 58C300 44 350 62 390 52V104C320 132 250 88 170 106C100 122 40 118 0 100Z"
          fill={colors.shapes.bordeaux}
        />
      </>
    );
  }
  if (variant === 'onboarding') {
    return (
      <>
        <Path d="M0 0H390V34C320 56 250 44 190 32C130 20 60 20 0 40Z" fill={colors.shapes.bordeaux} />
        <Path
          d="M0 40C60 20 130 20 190 32C250 44 320 56 390 34V50C320 72 250 60 190 48C130 36 60 36 0 56Z"
          fill={colors.shapes.peche}
        />
      </>
    );
  }
  return (
    <>
      <Path d="M0 0H390V44C320 74 250 56 190 40C130 24 60 24 0 52Z" fill={colors.shapes.bordeaux} />
      <Path
        d="M0 52C60 24 130 24 190 40C250 56 320 74 390 44V62C320 92 250 74 190 58C130 42 60 42 0 70Z"
        fill={colors.shapes.peche}
      />
    </>
  );
}

function Bottom({ variant }: { variant: WaveVariant }) {
  if (variant === 'splash') {
    return (
      <>
        <Path d="M0 72C70 42 150 82 230 62C300 46 350 56 390 42V150H0Z" fill={colors.shapes.orange} />
        <Path d="M0 108C80 88 150 122 230 102C300 84 350 94 390 80V150H0Z" fill={colors.shapes.jaune} />
      </>
    );
  }
  if (variant === 'onboarding') {
    return (
      <>
        <Path d="M0 84C70 58 150 90 230 74C300 60 350 66 390 52V150H0Z" fill={colors.shapes.peche} fillOpacity={0.7} />
        <Path d="M0 118C80 98 150 126 230 112C300 100 350 104 390 94V150H0Z" fill={colors.shapes.jaune} fillOpacity={0.55} />
      </>
    );
  }
  return (
    <>
      <Path d="M0 74C80 44 150 64 230 74C300 82 350 58 390 44V150H0Z" fill={colors.shapes.peche} fillOpacity={0.7} />
      <Path d="M0 112C80 88 150 108 230 116C300 122 350 102 390 92V150H0Z" fill={colors.shapes.jaune} fillOpacity={0.45} />
    </>
  );
}

const styles = StyleSheet.create({
  top: { position: 'absolute', top: 0, left: 0, right: 0 },
  bottom: { position: 'absolute', bottom: 0, left: 0, right: 0 },
});
