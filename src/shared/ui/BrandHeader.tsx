import { fr } from '@/i18n';
import { colors, spacing } from '@/themes';
import { StyleSheet, View } from 'react-native';
import { AppText } from './AppText';
import { Logo } from './Logo';
import { OrnamentDivider } from './OrnamentDivider';

type Props = {
  logoSize?: number;
  logoDisc?: 'peach' | 'white';
  withDivider?: boolean;
  // Version du démarrage : nom en 36 px.
  large?: boolean;
};

// Logo, nom (« Close » bordeaux, « IA » orange) et slogan.
export function BrandHeader({ logoSize = 64, logoDisc = 'peach', withDivider = true, large = false }: Props) {
  return (
    <View style={styles.container}>
      <Logo size={logoSize} disc={logoDisc} />
      <View style={styles.names}>
        <AppText variant="brand" style={large && styles.large}>
          {fr.brand.name}{' '}
          <AppText variant="brand" style={[styles.accent, large && styles.large]}>
            {fr.brand.accent}
          </AppText>
        </AppText>
        <AppText variant="tagline">{fr.brand.tagline}</AppText>
      </View>
      {withDivider ? <OrnamentDivider /> : null}
    </View>
  );
}

const styles = StyleSheet.create({
  container: { alignItems: 'center', gap: spacing.md },
  names: { alignItems: 'center', gap: spacing.xs },
  accent: { color: colors.accent },
  large: { fontSize: 36 },
});
