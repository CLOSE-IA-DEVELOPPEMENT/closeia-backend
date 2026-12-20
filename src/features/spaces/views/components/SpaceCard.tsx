import { fr } from '@/i18n';
import { AppText, Card } from '@/shared/ui';
import { colors, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import type { ComponentProps } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import type { FolderTone, Space } from '../../models/space.type';
import { spaceDetailsLine } from '../../utils/spaceDetails';

type Props = { space: Space; tone: FolderTone; onPress: () => void };

export function SpaceCard({ space, tone, onPress }: Props) {
  const palette = colors.folder[tone];
  const processing = space.processingCount ?? 0;

  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="button"
      accessibilityLabel={`${space.name}. ${spaceDetailsLine(space)}`}
      style={({ pressed }) => pressed && styles.pressed}
    >
      <Card style={styles.card}>
        <View style={[styles.tile, { backgroundColor: palette.tile }]}>
          <Ionicons name="folder-open-outline" size={26} color={palette.icon} />
        </View>

        <View style={styles.info}>
          <View style={styles.titleRow}>
            <AppText style={styles.name} numberOfLines={1}>
              {space.name}
            </AppText>
            {processing > 0 && (
              <View style={styles.processingPill}>
                <Ionicons name="hourglass-outline" size={12} color={colors.info} />
                <AppText style={styles.processingText}>{fr.spaces.processing(processing)}</AppText>
              </View>
            )}
          </View>

          <View style={styles.metaRow}>
            {space.documentCount !== null && (
              <>
                <Meta icon="document-text-outline" text={fr.spaces.documentsCount(space.documentCount)} />
                <View style={styles.separator} />
              </>
            )}
            <Meta icon="globe-outline" text={fr.spaces.language[space.language]} />
          </View>
          <Meta icon="lock-closed-outline" text={fr.spaces.visibility[space.visibility]} />
        </View>

        <Ionicons name="chevron-forward" size={20} color={colors.iconInactive} />
      </Card>
    </Pressable>
  );
}

function Meta({ icon, text }: { icon: ComponentProps<typeof Ionicons>['name']; text: string }) {
  return (
    <View style={styles.meta}>
      <Ionicons name={icon} size={13} color={colors.textSecondary} />
      <AppText variant="caption" style={styles.metaText}>
        {text}
      </AppText>
    </View>
  );
}

const styles = StyleSheet.create({
  pressed: { opacity: 0.9 },
  card: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
  },
  tile: {
    width: 52,
    height: 52,
    borderRadius: 14,
    alignItems: 'center',
    justifyContent: 'center',
  },
  info: { flex: 1, gap: spacing.xs + 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: {
    flexShrink: 1,
    fontSize: 17,
    fontWeight: '600',
    color: colors.primaryPressed,
  },
  processingPill: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 4,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    borderRadius: 999,
    backgroundColor: colors.infoSurface,
  },
  processingText: { fontSize: 12, fontWeight: '500', color: colors.info },
  metaRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  meta: { flexDirection: 'row', alignItems: 'center', gap: 4 },
  metaText: { color: colors.textSecondary, fontSize: 12 },
  separator: { width: 1, height: 12, backgroundColor: colors.borderStrong },
});