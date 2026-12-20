import { SpaceDetailScreen } from '@/features/spaces';
import { useLocalSearchParams } from 'expo-router';

export default function SpaceRoute() {
  const { id } = useLocalSearchParams<{ id: string }>();
  return <SpaceDetailScreen spaceId={id} />;
}
