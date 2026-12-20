import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, radius, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { ActivityIndicator, FlatList, Pressable, RefreshControl, StyleSheet, View } from 'react-native';
import type { DocumentsErrorKind } from '../../models/document.type';
import { useDocumentListViewModel } from '../../viewmodels/useDocumentListViewModel';
import { DocumentRow } from './DocumentRow';

type Props = { spaceId: string; canImport?: boolean };

function ErrorMessage({ kind }: { kind: DocumentsErrorKind }) {
  return (
    <View style={styles.error} accessibilityRole="alert">
      <AppText variant="caption" style={styles.errorText}>
        {fr.documents.errors[kind]}
      </AppText>
    </View>
  );
}

export function DocumentList({ spaceId, canImport = true }: Props) {
  const { items, isLoading, isRefreshing, error, refresh, retry } =
    useDocumentListViewModel(spaceId);

  if (isLoading) {
    return (
      <View style={styles.center}>
        <ActivityIndicator color={colors.primary} accessibilityLabel={fr.documents.loading} />
      </View>
    );
  }

  // Erreur sans aucun document à montrer : message plein écran avec « Réessayer ».
  if (error && items.length === 0) {
    return (
      <View style={styles.center}>
        <ErrorMessage kind={error} />
        <Pressable onPress={retry} accessibilityRole="button" style={styles.retry}>
          <AppText variant="link">{fr.documents.retry}</AppText>
        </Pressable>
      </View>
    );
  }

  return (
    <FlatList
      style={styles.list}
      data={items}
      keyExtractor={(item) => item.id}
      renderItem={({ item }) => <DocumentRow item={item} />}
      ItemSeparatorComponent={() => <View style={styles.separator} />}
      contentContainerStyle={items.length === 0 ? styles.emptyContent : styles.content}
      // Erreur alors qu'on a déjà une liste : bandeau au-dessus, la liste reste visible.
      ListHeaderComponent={error ? <ErrorMessage kind={error} /> : undefined}
      ListEmptyComponent={
        <View style={styles.center}>
          <Ionicons name="folder-open-outline" size={40} color={colors.iconInactive} />
          <AppText variant="button">{fr.documents.empty}</AppText>
          <AppText variant="caption">
            {canImport ? fr.documents.emptyHint : fr.documents.emptyHintReadOnly}
          </AppText>
        </View>
      }
      refreshControl={
        <RefreshControl
          refreshing={isRefreshing}
          onRefresh={refresh}
          colors={[colors.primary]}
          tintColor={colors.primary}
        />
      }
    />
  );
}

const styles = StyleSheet.create({
  list: { flex: 1 },
  content: { padding: spacing.md },
  emptyContent: { flexGrow: 1, justifyContent: 'center', padding: spacing.md },
  separator: { height: spacing.sm },
  center: { flex: 1, alignItems: 'center', justifyContent: 'center', gap: spacing.sm, padding: spacing.lg },
  error: {
    backgroundColor: colors.dangerSurface,
    borderWidth: 1,
    borderColor: colors.dangerBorder,
    borderRadius: radius.md,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  errorText: { color: colors.danger, textAlign: 'center' },
  retry: { paddingVertical: spacing.sm, paddingHorizontal: spacing.md },
});