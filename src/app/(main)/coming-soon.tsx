import { ComingSoonScreen } from '@/shared/ui';
import { useLocalSearchParams } from 'expo-router';

// Écran provisoire des destinations pas encore réalisées (voir shared/navigation/routes.ts).
export default function ComingSoonRoute() {
  const { title } = useLocalSearchParams<{ title?: string }>();
  return <ComingSoonScreen title={title} />;
}
