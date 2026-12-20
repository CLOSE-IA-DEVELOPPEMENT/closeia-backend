import { fr } from '@/i18n';
import { Card } from '@/shared/ui';
import { colors, spacing } from '@/themes';
import { useEffect, useRef } from 'react';
import { Animated, StyleSheet, View } from 'react-native';

const SKELETON_COUNT = 4;

// Carte « fantôme » affichée pendant le chargement de la liste.
export function SpaceCardSkeleton() {
  return (
    <Card style={styles.card}>
      <View style={styles.tile} />
      <View style={styles.info}>
        <View style={[styles.line, styles.lineTop]} />
        <View style={[styles.line, styles.lineBottom]} />
      </View>
      <View style={styles.dot} />
    </Card>
  );
}


export function SpacesSkeletonList() {
  const opacity = useRef(new Animated.Value(1)).current;

  useEffect(() => {
    const pulse = Animated.loop(
      Animated.sequence([
        Animated.timing(opacity, { toValue: 0.5, duration: 700, useNativeDriver: true }),
        Animated.timing(opacity, { toValue: 1, duration: 700, useNativeDriver: true }),
      ]),
    );
    pulse.start();
    return () => pulse.stop();
  }, [opacity]);

  return (
    <Animated.View
      style={[styles.list, { opacity }]}
      accessible
      accessibilityLabel={fr.spaces.subtitleLoading}
      importantForAccessibility="yes"
    >
      {Array.from({ length: SKELETON_COUNT }, (_, index) => (
        <SpaceCardSkeleton key={index} />
      ))}
    </Animated.View>
  );
}

const styles = StyleSheet.create({
  list: { padding: spacing.md, gap: spacing.md },
  card: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.md },
  tile: { width: 52, height: 52, borderRadius: 14, backgroundColor: colors.neutralSurface },
  info: { flex: 1, gap: spacing.sm },
  line: { height: 12, borderRadius: 6 },
  lineTop: { width: '75%', backgroundColor: colors.neutralSurface },
  lineBottom: { width: '55%', backgroundColor: colors.peach },
  dot: { width: 16, height: 16, borderRadius: 8, backgroundColor: colors.peach },
});