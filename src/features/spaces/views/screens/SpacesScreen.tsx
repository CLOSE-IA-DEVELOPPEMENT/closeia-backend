import { useConfirmSignOut } from '@/features/auth';
import { fr } from '@/i18n';
import { routes } from '@/shared/navigation/routes';
import { BottomTabBar, Screen, ScreenHeader, TAB_BAR_TOTAL_HEIGHT } from '@/shared/ui';
import { colors, spacing } from '@/themes';
import { useRouter } from 'expo-router';
import { FlatList, RefreshControl, StyleSheet, View } from 'react-native';
import { toneFor } from '../../utils/folderTone';
import { useSpacesViewModel } from '../../viewmodels/useSpacesViewModel';
import { SpaceCard } from '../components/SpaceCard';
import { SpacesSkeletonList } from '../components/SpaceCardSkeleton';
import { SpacesEmptyState } from '../components/SpacesEmptyState';
import { SpacesErrorBanner, SpacesErrorState } from '../components/SpacesErrorState';

// Onglet « Espaces » : les espaces documentaires de l'école, publiés côté serveur.
export function SpacesScreen() {
  const router = useRouter();
  const confirmSignOut = useConfirmSignOut();
  const { spaces, subtitle, isLoading, isRefreshing, error, refresh, retry } = useSpacesViewModel();

  return (
    <Screen edges={['left', 'right']}>
      <ScreenHeader
        title={fr.spaces.title}
        subtitle={subtitle}
        onMenu={confirmSignOut}
        menuLabel={fr.spaces.menu}
      />

      <View style={styles.body}>
        {isLoading ? (
          <SpacesSkeletonList />
        ) : error && spaces.length === 0 ? (
          <SpacesErrorState kind={error} onRetry={retry} />
        ) : (
          <FlatList
            data={spaces}
            keyExtractor={(item) => item.id}
            renderItem={({ item, index }) => (
              <SpaceCard
                space={item}
                tone={toneFor(index)}
                onPress={() => router.push(routes.spaceDetail(item.id))}
              />
            )}
            ItemSeparatorComponent={() => <View style={styles.separator} />}
            ListHeaderComponent={error ? <SpacesErrorBanner kind={error} /> : undefined}
            ListEmptyComponent={<SpacesEmptyState />}
            contentContainerStyle={spaces.length === 0 ? styles.emptyContent : styles.list}
            showsVerticalScrollIndicator={false}
            refreshControl={
              <RefreshControl
                refreshing={isRefreshing}
                onRefresh={refresh}
                colors={[colors.primary]}
                tintColor={colors.primary}
              />
            }
          />
        )}
      </View>

      <BottomTabBar active="spaces" />
    </Screen>
  );
}

const styles = StyleSheet.create({
  body: { flex: 1 },
  list: {
    paddingHorizontal: spacing.md,
    paddingTop: spacing.md,
    paddingBottom: TAB_BAR_TOTAL_HEIGHT + spacing.xl,
  },
  emptyContent: { flexGrow: 1, paddingHorizontal: spacing.md, paddingTop: spacing.md },
  separator: { height: spacing.md },
});