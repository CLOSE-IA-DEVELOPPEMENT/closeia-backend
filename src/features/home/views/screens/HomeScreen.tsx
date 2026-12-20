import { toneFor } from '@/features/spaces';
import { fr } from '@/i18n';
import { useConfirmSignOut } from '@/features/auth';
import { routes } from '@/shared/navigation/routes';
import { AppText, Screen } from '@/shared/ui';
import { colors, radius, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { useRouter } from 'expo-router';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { ConnectionBadge } from '@/features/connection';
import { useHomeViewModel } from '../../viewmodels/useHomeViewModel';
import { HomeHeader } from '../components/HomeHeader';
import { RecentRow } from '../components/RecentRow';
import { SearchBar } from '../components/SearchBar';
import { StatCard } from '../components/StatCard';

// Accueil : chaque zone mène à un écran (voir shared/navigation/routes.ts).
export function HomeScreen() {
  const router = useRouter();
  const confirmSignOut = useConfirmSignOut();
  const vm = useHomeViewModel();

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <HomeHeader
        initials={vm.initials}
        photo={vm.photo}
        connection={vm.connection}
        onMenu={confirmSignOut}
        onCamera={() => router.push(routes.assistanceAR)}
        onNotifications={() => router.push(routes.notifications)}
        onProfile={() => router.push(routes.profile)}
      />

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>
        <View style={styles.chips}>
          {vm.roleLabel ? (
            <View style={styles.roleChip}>
              <Ionicons name="school-outline" size={14} color={colors.primary} />
              <AppText variant="caption" style={styles.roleText}>
                {vm.roleLabel}
              </AppText>
            </View>
          ) : null}
          <ConnectionBadge status={vm.connection} />
        </View>

        <View style={styles.greeting}>
          <AppText variant="title" style={styles.greetingTitle} accessibilityRole="header">
            {vm.displayName ? fr.home.greeting(vm.displayName) : fr.home.greetingAnonymous}
          </AppText>
          <AppText variant="body" style={styles.left}>
            {fr.home.ready}
          </AppText>
        </View>

        <SearchBar onPress={() => router.push(routes.search)} />

        <View style={styles.section}>
          <AppText variant="caption" style={styles.sectionTitle}>
            {fr.home.glance}
          </AppText>
          <View style={styles.stats}>
            <StatCard
              icon="document-text-outline"
              value={vm.stats.documents}
              label={fr.home.documents}
              onPress={() => router.push(routes.spaces)}
            />
            <StatCard
              icon="chatbubbles-outline"
              value={vm.stats.discussions}
              label={fr.home.discussions}
              onPress={() => router.push(routes.conversations)}
            />
            <StatCard
              icon="cloud-done-outline"
              iconColor={colors.success}
              value={vm.stats.offline}
              label={fr.home.offline}
              onPress={() => router.push(routes.offlineSync)}
            />
          </View>
        </View>

        <Pressable
          onPress={() => router.push(routes.newConversation)}
          accessibilityRole="button"
          accessibilityLabel={fr.home.ask}
          style={({ pressed }) => [styles.ask, pressed && styles.askPressed]}
        >
          <Ionicons name="sparkles-outline" size={20} color={colors.onAccent} />
          <AppText variant="button" style={styles.askText}>
            {fr.home.ask}
          </AppText>
        </Pressable>

        {vm.recentSpaces.length > 0 ? (
          <View style={styles.section}>
            <View style={styles.sectionRow}>
              <AppText variant="caption" style={styles.sectionTitle}>
                {fr.home.recent}
              </AppText>
              <Pressable onPress={() => router.push(routes.spaces)} hitSlop={8} accessibilityRole="link">
                <AppText variant="link">{fr.home.seeAll}</AppText>
              </Pressable>
            </View>
            {vm.recentSpaces.map((space, index) => (
              <RecentRow
                key={space.id}
                space={space}
                tone={toneFor(index)}
                onPress={() => router.push(routes.spaceDetail(space.id))}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg - 4 },
  chips: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  roleChip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 6,
    paddingVertical: 4,
    paddingHorizontal: 10,
    borderRadius: radius.pill,
    backgroundColor: colors.peach,
  },
  roleText: { color: colors.primary, fontWeight: '600' },
  greeting: { gap: 4 },
  greetingTitle: { textAlign: 'left', fontSize: 24 },
  left: { textAlign: 'left' },
  section: { gap: spacing.sm + 4 },
  sectionRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  sectionTitle: { fontWeight: '600', color: colors.textPrimary },
  stats: { flexDirection: 'row', gap: spacing.sm + 4 },
  ask: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.accent,
    shadowColor: colors.accent,
    shadowOpacity: 0.3,
    shadowRadius: 12,
    shadowOffset: { width: 0, height: 6 },
    elevation: 5,
  },
  askPressed: { opacity: 0.9 },
  askText: { color: colors.onAccent, fontWeight: '700' },
});
