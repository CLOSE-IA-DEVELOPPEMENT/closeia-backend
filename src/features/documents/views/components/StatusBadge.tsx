import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { radius, spacing, statusColors } from '@/themes';
import { StyleSheet, View } from 'react-native';
import type { DocumentStatus } from '../../models/document.type';

const TONE: Record<DocumentStatus, keyof typeof statusColors> = {
  pending: 'neutral',
  ocr: 'progress',
  segmenting: 'progress',
  indexing: 'progress',
  available: 'success',
  error: 'danger',
};

export function StatusBadge({ status }: { status: DocumentStatus }) {
  const tone = statusColors[TONE[status]];
  const label = fr.documents.status[status];

  return (
    <View
      style={[styles.badge, { backgroundColor: tone.background }]}
      accessible
      accessibilityLabel={`${fr.documents.statusLabel} : ${label}`}
    >
      <View style={[styles.dot, { backgroundColor: tone.text }]} />
      <AppText variant="caption" style={{ color: tone.text, fontWeight: '600' }}>
        {label}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    alignSelf: 'flex-start',
    gap: spacing.sm - 2,
    paddingVertical: spacing.xs,
    paddingHorizontal: spacing.sm + 2,
    borderRadius: radius.pill,
  },
  dot: { width: 6, height: 6, borderRadius: 3 },
});