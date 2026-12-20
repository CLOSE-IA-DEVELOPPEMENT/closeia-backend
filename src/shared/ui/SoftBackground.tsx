import { colors } from '@/themes';
import { StyleSheet, View } from 'react-native';
import Svg, { Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

export function SoftBackground() {
  return (
    <View style={StyleSheet.absoluteFill} pointerEvents="none">
      <Svg width="100%" height="100%">
        <Defs>
          <LinearGradient id="softBackground" x1="0" y1="0" x2="0" y2="1">
            <Stop offset="0" stopColor={colors.backgroundLight} />
            <Stop offset="1" stopColor={colors.background} />
          </LinearGradient>
        </Defs>
        <Rect width="100%" height="100%" fill="url(#softBackground)" />
      </Svg>
    </View>
  );
}
