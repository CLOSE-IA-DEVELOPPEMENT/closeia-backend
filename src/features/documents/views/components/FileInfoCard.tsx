import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, radius, spacing, statusColors, typography } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { Image } from 'expo-image';
import { StyleSheet, View } from 'react-native';
import type { PickedFile } from '../../models/import.types';
import { formatFileSize, formatFileType } from '../../utils/format';

export function FileInfoCard({ file }: { file: PickedFile }) {
  const text = fr.documents.importScreen;
  const hasPreview = file.mimeType.startsWith('image/') && file.uri !== '';
  const details = [formatFileType(file.mimeType), file.sizeBytes !== null ? formatFileSize(file.sizeBytes) : '']
    .filter(Boolean)
    .join(' · ');

  return (
    <View
      style={styles.card}
      accessible
      accessibilityLabel={`${text.selectedTitle}. ${file.name}. ${details}. ${text.validFormat}`}
    >
      <View style={styles.preview}>
        {hasPreview ? (
          <Image source={{ uri: file.uri }} style={styles.image} contentFit="cover" />
        ) : (
          <Ionicons name="document-text-outline" size={40} color={colors.primary} />
        )}
      </View>

      <View style={styles.texts}>
        <AppText variant="button" style={styles.title}>
          {text.selectedTitle}
        </AppText>
        <AppText variant="button" style={styles.fileName} numberOfLines={2} ellipsizeMode="middle">
          {file.name}
        </AppText>
        <AppText variant="caption">{details}</AppText>

        <View style={styles.valid}>
          <Ionicons name="checkmark-circle" size={18} color={statusColors.success.text} />
          <AppText variant="caption" style={styles.validText}>
            {text.validFormat}
          </AppText>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    backgroundColor: colors.surface,
    borderRadius: radius.lg,
    borderWidth: 1,
    borderColor: colors.border,
  },
  preview: {
    width: 88,
    height: 88,
    borderRadius: radius.md,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
    overflow: 'hidden',
  },
  image: { width: '100%', height: '100%' },
  texts: { flex: 1, gap: 4 },
  title: { fontWeight: typography.weight.semibold, color: colors.primaryPressed },
  fileName: { fontSize: 14, color: colors.link },
  valid: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: 6,
    marginTop: 4,
    paddingVertical: 4,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
    backgroundColor: statusColors.success.background,
  },
  validText: { color: statusColors.success.text, fontWeight: typography.weight.semibold },
});