import { fr } from '@/i18n';
import { routes } from '@/shared/navigation/routes';
import { colors, softShadow } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { useRouter, type Href } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText } from './AppText';

export type TabKey = 'conversations' | 'spaces' | 'search';

export const TAB_BAR_HEIGHT = 68;
const RAISE = 24; // l'onglet actif dépasse de la barre
const CIRCLE = 56;
// Hauteur totale occupée au-dessus de la zone sûre (barre + partie surélevée).
export const TAB_BAR_TOTAL_HEIGHT = TAB_BAR_HEIGHT + RAISE;

type TabDef = {
  key: TabKey;
  label: string;
  icon: keyof typeof Ionicons.glyphMap;
  iconActive: keyof typeof Ionicons.glyphMap;
  href: Href;
};

const TABS: TabDef[] = [
  { key: 'conversations', label: fr.tabs.conversations, icon: 'chatbubbles-outline', iconActive: 'chatbubbles', href: routes.conversations },
  { key: 'spaces', label: fr.tabs.spaces, icon: 'folder-open-outline', iconActive: 'folder-open', href: routes.spaces },
  { key: 'search', label: fr.tabs.search, icon: 'search-outline', iconActive: 'search', href: routes.search },
];

// Barre d'onglets : l'onglet actif est surélevé dans un cercle bordeaux.
// À n'utiliser que sur Conversations, Espaces et Recherche.
export function BottomTabBar({ active }: { active: TabKey }) {
  const router = useRouter();
  const insets = useSafeAreaInsets();

  return (
    <View style={[styles.wrapper, { height: TAB_BAR_HEIGHT + RAISE + insets.bottom }]}>
      <View style={[styles.bar, { height: TAB_BAR_HEIGHT + insets.bottom }]} />
      <View style={[styles.row, { height: TAB_BAR_HEIGHT + RAISE, bottom: insets.bottom }]}>
        {TABS.map((tab) => {
          const selected = tab.key === active;
          return (
            <Pressable
              key={tab.key}
              style={styles.tab}
              accessibilityRole="tab"
              accessibilityLabel={tab.label}
              accessibilityState={{ selected }}
              onPress={() => {
                if (!selected) router.replace(tab.href);
              }}
            >
              {selected ? (
                <View style={styles.activeColumn}>
                  <View style={styles.circle}>
                    <Ionicons name={tab.iconActive} size={26} color={colors.white} />
                  </View>
                  <AppText style={styles.labelActive}>{tab.label}</AppText>
                </View>
              ) : (
                <View style={styles.inactiveColumn}>
                  <Ionicons name={tab.icon} size={24} color={colors.iconInactive} />
                  <AppText style={styles.label}>{tab.label}</AppText>
                </View>
              )}
            </Pressable>
          );
        })}
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { backgroundColor: 'transparent' },
  bar: {
    position: 'absolute',
    left: 0,
    right: 0,
    bottom: 0,
    backgroundColor: colors.surface,
    borderTopWidth: 1,
    borderColor: colors.border,
    borderTopLeftRadius: 24,
    borderTopRightRadius: 24,
  },
  row: { position: 'absolute', left: 0, right: 0, flexDirection: 'row' },
  tab: { flex: 1 },
  inactiveColumn: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: 2,
    paddingTop: RAISE,
  },
  activeColumn: { flex: 1, alignItems: 'center', justifyContent: 'flex-start' },
  circle: {
    width: CIRCLE,
    height: CIRCLE,
    borderRadius: CIRCLE / 2,
    backgroundColor: colors.primary,
    alignItems: 'center',
    justifyContent: 'center',
    // anneau de la couleur du fond : effet d'encoche
    borderWidth: 4,
    borderColor: colors.background,
    ...softShadow,
  },
  label: { fontSize: 12, fontWeight: '500', color: colors.textSecondary },
  labelActive: { fontSize: 12, fontWeight: '700', color: colors.primary, marginTop: 2 },
});
