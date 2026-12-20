import { canManageSpaces, useAuth } from '@/features/auth';
import { DocumentList } from '@/features/documents';
import { spaceDetailsLine } from '../../utils/spaceDetails'
import { fr } from '@/i18n';
import { routes } from '@/shared/navigation/routes';
import { AppText, Screen, ScreenHeader } from '@/shared/ui';
import { colors, spacing } from '@/themes';
import { useRouter } from 'expo-router';
import { ActivityIndicator, StyleSheet, View } from 'react-native';
import { useSpaceDetailViewModel } from '../../viewmodels/useSpaceDetailViewModel';
import { FloatingButton } from '../components/FloatingButton';

type Props = { spaceId: string };

// Détail d'un espace et de ses documents (écran de détail : flèche retour, pas d'onglets).
export function SpaceDetailScreen({ spaceId }: Props) {
  const router = useRouter();
  const { user } = useAuth();
  const canImport = canManageSpaces(user?.role);
  const { space, loading, error } = useSpaceDetailViewModel(spaceId);

  const goBack = () => {
    if (router.canGoBack()) router.back();
    else router.replace(routes.spaces);
  };

  // Choix de la source, envoi et suivi du statut.
  const handleImport = () => {
    router.push({
      pathname: '/spaces/[id]/import',
      params: { id: spaceId, name: space?.name ?? '' },
    });
  };

    const subtitle = space ? spaceDetailsLine(space) : undefined;
   
  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <ScreenHeader
        title={space?.name ?? ''}
        subtitle={subtitle}
        onBack={goBack}
        backLabel={fr.spaces.detail.back}
        align="center"
        compact
      />

      {loading ? (
        <ActivityIndicator style={styles.loader} color={colors.primary} />
      ) : !space ? (
        <View style={styles.notFound}>
          <AppText variant="body">{error ? fr.spaces.loadError : fr.spaces.notFound}</AppText>
        </View>
      ) : (
        <>
          <View style={styles.listArea}>
            <DocumentList spaceId={spaceId} canImport={canImport} />
          </View>
          {canImport ? (
            <FloatingButton label={fr.spaces.detail.importAction} icon="add" onPress={handleImport} />
          ) : null}
        </>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  loader: { marginTop: spacing.xl },
  listArea: { flex: 1, paddingTop: spacing.md },
  notFound: { flex: 1, alignItems: 'center', justifyContent: 'center', padding: spacing.xl },
});
