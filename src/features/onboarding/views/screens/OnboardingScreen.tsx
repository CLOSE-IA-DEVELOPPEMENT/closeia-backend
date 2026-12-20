import { fr } from '@/i18n';
import { AppText, Screen } from '@/shared/ui';
import { colors, radius, spacing } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { useRef } from 'react';
import {
  FlatList,
  Pressable,
  StyleSheet,
  useWindowDimensions,
  View,
  type NativeScrollEvent,
  type NativeSyntheticEvent,
} from 'react-native';
import { ONBOARDING_PAGES, type OnboardingPage } from '../../models/onboarding.type';
import { useOnboardingViewModel } from '../../viewmodels/useOnboardingViewModel';
import { AnswerPreview } from '../components/AnswerPreview';
import { AskIllustration } from '../components/AskIllustration';
import { ConsentNote } from '../components/ConsentNote';
import { OfflinePreview } from '../components/OfflinePreview';
import { OnboardingHeader } from '../components/OnboardingHeader';
import { PageDots } from '../components/PageDots';

function Illustration({ page }: { page: OnboardingPage }) {
  if (page === 'ask') return <AskIllustration />;
  if (page === 'sources') return <AnswerPreview />;
  return <OfflinePreview />;
}

// Présentation de l'application en trois pages. La dernière demande d'accepter les conditions.
export function OnboardingScreen() {
  const { width } = useWindowDimensions();
  const listRef = useRef<FlatList<OnboardingPage>>(null);
  const { page, setPage, isLast, accepting, accept, lastPage } = useOnboardingViewModel();

  const goTo = (index: number) => {
    listRef.current?.scrollToIndex({ index, animated: true });
    setPage(index);
  };

  const handleNext = () => {
    if (isLast) void accept();
    else goTo(page + 1);
  };

  const handleScrollEnd = (event: NativeSyntheticEvent<NativeScrollEvent>) => {
    setPage(Math.round(event.nativeEvent.contentOffset.x / width));
  };

  return (
    <Screen background="onboarding">
      <OnboardingHeader showSkip={!isLast} onSkip={() => goTo(lastPage)} />

      <FlatList
        ref={listRef}
        data={ONBOARDING_PAGES as unknown as OnboardingPage[]}
        keyExtractor={(item) => item}
        horizontal
        pagingEnabled
        showsHorizontalScrollIndicator={false}
        onMomentumScrollEnd={handleScrollEnd}
        getItemLayout={(_, index) => ({ length: width, offset: width * index, index })}
        renderItem={({ item, index }) => {
          const slide = fr.onboarding.slides[index];
          return (
            <View style={[styles.slide, { width }]}>
              <View style={styles.illustration}>
                <Illustration page={item} />
              </View>
              <AppText variant="title" style={styles.title} accessibilityRole="header">
                {slide.title}
              </AppText>
              <AppText variant="body" style={styles.body}>
                {slide.body}
              </AppText>
              {item === 'offline' ? <ConsentNote /> : null}
            </View>
          );
        }}
      />

      <View style={styles.footer}>
        <PageDots total={ONBOARDING_PAGES.length} current={page} />
        <Pressable
          onPress={handleNext}
          disabled={accepting}
          accessibilityRole="button"
          accessibilityLabel={isLast ? fr.onboarding.accept : fr.onboarding.next}
          accessibilityState={{ disabled: accepting }}
          style={({ pressed }) => [styles.button, pressed && styles.pressed, accepting && styles.disabled]}
        >
          {isLast ? <Ionicons name="shield-checkmark-outline" size={20} color={colors.white} /> : null}
          <AppText variant="button" style={styles.buttonText}>
            {isLast ? fr.onboarding.accept : fr.onboarding.next}
          </AppText>
          {isLast ? null : <Ionicons name="arrow-forward" size={20} color={colors.white} />}
        </Pressable>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  slide: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg + 4,
  },
  illustration: { marginBottom: spacing.sm, alignItems: 'center' },
  title: { textAlign: 'center' },
  body: { textAlign: 'center' },
  footer: { gap: spacing.md, paddingHorizontal: spacing.lg, paddingBottom: spacing.lg },
  button: {
    minHeight: 56,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    borderRadius: radius.pill,
    backgroundColor: colors.primary,
  },
  buttonText: { color: colors.white },
  pressed: { backgroundColor: colors.primaryPressed },
  disabled: { opacity: 0.6 },
});
