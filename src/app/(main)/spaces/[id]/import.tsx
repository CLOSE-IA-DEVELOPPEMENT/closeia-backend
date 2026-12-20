import { ImportDocumentScreen } from '@/features/documents';
import { useLocalSearchParams } from 'expo-router';

export default function ImportRoute() {
  const { id, name } = useLocalSearchParams<{ id: string; name?: string }>();
  return <ImportDocumentScreen spaceId={id} spaceName={name || undefined} />;
}
