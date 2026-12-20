import { fr } from '@/i18n';
import { AppText } from '@/shared/ui';
import { colors, radius, softShadow, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

// Page 3 : un téléphone hors ligne qui garde ses documents en stockage local.
export function OfflinePreview() {
  const t = fr.onboarding.offline;
  return (
    <View style={styles.wrap} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={[styles.sideDoc, styles.left]}>
        <View style={styles.pdf}>
          <AppText style={styles.pdfText}>PDF</AppText>
        </View>
        <View style={styles.line} />
        <View style={styles.line} />
      </View>
      <View style={[styles.sideDoc, styles.right]}>
        <Ionicons name="checkmark-circle" size={16} color={colors.success} />
        <View style={styles.line} />
        <View style={styles.line} />
      </View>

      <View style={styles.phone}>
        <View style={styles.offlineChip}>
          <View style={styles.dot} />
          <AppText style={styles.offlineText}>{t.badge}</AppText>
        </View>
        <View style={styles.storage}>
          <Ionicons name="cloud-offline-outline" size={24} color={colors.primary} />
        </View>
        <AppText style={styles.storageText}>{t.storage}</AppText>
      </View>

      <View style={styles.docCard}>
        <View style={styles.docTile}>
          <Ionicons name="folder-open-outline" size={18} color={colors.onAccent} />
        </View>
        <View>
          <AppText style={styles.docName}>{t.docName}</AppText>
          <AppText style={styles.docState}>{t.docState}</AppText>
        </View>
        <Ionicons name="checkmark-circle" size={18} color={colors.success} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrap: { width: 300, height: 190 },
  sideDoc: {
    position: 'absolute',
    top: 24,
    width: 70,
    height: 96,
    borderRadius: 10,
    padding: 8,
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  left: { left: 10, transform: [{ rotate: '-6deg' }] },
  right: { right: 10, transform: [{ rotate: '6deg' }], alignItems: 'flex-end' },
  pdf: { alignSelf: 'flex-start', backgroundColor: colors.primary, borderRadius: 4, paddingHorizontal: 5 },
  pdfText: { fontSize: 9, fontWeight: '700', color: colors.white },
  line: { height: 5, borderRadius: 3, backgroundColor: colors.peach, alignSelf: 'stretch' },
  phone: {
    position: 'absolute',
    left: 90,
    top: 0,
    width: 120,
    height: 140,
    borderRadius: 22,
    borderWidth: 3,
    borderColor: colors.primary,
    backgroundColor: colors.surface,
    alignItems: 'center',
    paddingTop: spacing.md,
    gap: spacing.sm,
    ...softShadow,
  },
  offlineChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: 8,
    paddingVertical: 2,
    borderRadius: radius.pill,
    backgroundColor: colors.infoSurface,
  },
  dot: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.accent },
  offlineText: { fontSize: 10, fontWeight: '600', color: colors.info },
  storage: {
    width: 44,
    height: 44,
    borderRadius: 12,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
  },
  storageText: { fontSize: 10, fontWeight: '500', color: colors.textSecondary },
  docCard: {
    position: 'absolute',
    left: 50,
    top: 132,
    width: 200,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    padding: spacing.sm + 2,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...softShadow,
  },
  docTile: {
    width: 30,
    height: 30,
    borderRadius: 8,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
  docName: { fontSize: 12, fontWeight: '600', color: colors.textPrimary },
  docState: { fontSize: 11, fontWeight: '500', color: colors.success },
});
