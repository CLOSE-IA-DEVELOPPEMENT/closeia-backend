import { colors } from '@/themes';
import { ReactNode } from 'react';
import { StyleProp, StyleSheet, View, ViewStyle } from 'react-native';
import { Edge, SafeAreaView } from 'react-native-safe-area-context';
import { BackgroundShapes } from './BackgroundShapes';
import { SoftBackground } from './SoftBackground';

type Props = {
  children: ReactNode;
  background?: 'plain' | 'shapes' | 'splash' | 'onboarding' | 'soft';
  // Bords protégés par la zone sûre. Les écrans à bande bordeaux retirent « top » :
  // la bande gère elle-même l'espace de la barre d'état.
  edges?: Edge[];
  style?: StyleProp<ViewStyle>;
};

export function Screen({ children, background = 'plain', edges, style }: Props) {
  return (
    <View style={styles.root}>
      {background === 'shapes' && <BackgroundShapes variant="login" />}
      {background === 'splash' && <BackgroundShapes variant="splash" />}
      {background === 'onboarding' && <BackgroundShapes variant="onboarding" />}
      {background === 'soft' && <SoftBackground />}
      <SafeAreaView style={[styles.safe, style]} edges={edges}>
        {children}
      </SafeAreaView>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.background },
  safe: { flex: 1 },
});
