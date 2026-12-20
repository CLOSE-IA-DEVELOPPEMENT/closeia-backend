import { fr } from '@/i18n';
import { AppText, Screen, ScreenHeader } from '@/shared/ui';
import { colors, radius, spacing } from '@/themes';
import { useActionSheet } from '@expo/react-native-action-sheet';
import { Ionicons } from '@expo/vector-icons';
import * as Linking from 'expo-linking';
import { useNavigation, useRouter } from 'expo-router';
import { useEffect, useRef } from 'react';
import { Alert, ScrollView, StyleSheet, View } from 'react-native';
import { ActionButton } from '../components/ActionButton';
import { FileInfoCard } from '../components/FileInfoCard';
import { ImportErrorBanner } from '../components/ImportErrorBanner';
import { SourceCard } from '../components/SourceCard';
import { UploadProgress } from '../components/UploadProgress';
import { MAX_FILE_SIZE_MB } from '../../config/importRules';
import { useImportViewModel } from '../../viewmodels/useImportViewModel';

type Props = { spaceId: string; spaceName?: string };

export function ImportDocumentScreen({ spaceId, spaceName }: Props) {
  const text = fr.documents.importScreen;
  const router = useRouter();
  // Typage local de l'événement « beforeRemove » (non exposé par les types de expo-router).
  const navigation = useNavigation() as unknown as {
    addListener: (
      type: 'beforeRemove',
      callback: (event: { preventDefault: () => void; data: { action: unknown } }) => void,
    ) => () => void;
    dispatch: (action: never) => void;
  };
  const { showActionSheetWithOptions } = useActionSheet();
  const { file, error, progress, isUploading, uploaded, select, send, cancel } = useImportViewModel(spaceId);
  const leavingRef = useRef(false);

  // L'envoi a réussi : retour à l'écran des documents, où le nouveau document
  // apparaît avec le statut « En attente ».
  useEffect(() => {
    if (uploaded) router.back();
  }, [uploaded, router]);

  // Quitter l'écran pendant l'envoi : on demande confirmation.
  useEffect(() => {
    if (!isUploading) return undefined;
    return navigation.addListener('beforeRemove', (event) => {
      if (leavingRef.current) return;
      event.preventDefault();
      Alert.alert(text.leaveTitle, text.leaveMessage, [
        { text: text.stay, style: 'cancel' },
        {
          text: text.leave,
          style: 'destructive',
          onPress: () => {
            leavingRef.current = true;
            cancel();
            navigation.dispatch(event.data.action as never);
          },
        },
      ]);
    });
  }, [isUploading, navigation, cancel, text]);

  const chooseSource = () => {
    showActionSheetWithOptions(
      {
        title: text.sourceSheetTitle,
        options: [text.sources.file.title, text.sources.gallery.title, text.sources.camera.title, text.cancel],
        cancelButtonIndex: 3,
        icons: [
          <Ionicons key="file" name="document-text-outline" size={22} color={colors.textPrimary} />,
          <Ionicons key="gallery" name="image-outline" size={22} color={colors.textPrimary} />,
          <Ionicons key="camera" name="camera-outline" size={22} color={colors.textPrimary} />,
          <Ionicons key="cancel" name="close-outline" size={22} color={colors.textPrimary} />,
        ],
      },
      (index) => {
        if (index === 0) select('file');
        else if (index === 1) select('gallery');
        else if (index === 2) select('camera');
      },
    );
  };

  // Action proposée dans le bandeau d'erreur, selon le cas.
  const errorAction =
    error === 'camera_denied'
      ? { label: text.openSettings, run: () => { Linking.openSettings(); } }
      : file && (error === 'network' || error === 'unknown')
        ? { label: fr.documents.retry, run: send }
        : undefined;

  return (
    <Screen edges={['left', 'right', 'bottom']}>
      <ScreenHeader title={text.title} onBack={() => router.back()} backLabel={text.back} compact>
        {spaceName ? (
          <View style={styles.spacePill}>
            <AppText variant="caption" style={styles.spacePillText} numberOfLines={1}>
              {`${text.space} ${spaceName}`}
            </AppText>
          </View>
        ) : null}
      </ScreenHeader>

      <ScrollView contentContainerStyle={styles.content} showsVerticalScrollIndicator={false}>

        {file ? null : <AppText variant="body">{text.prompt}</AppText>}

        {error ? (
          <ImportErrorBanner kind={error} actionLabel={errorAction?.label} onAction={errorAction?.run} />
        ) : null}

        {file ? (
          <View style={styles.block}>
            <FileInfoCard file={file} />
            {isUploading ? <UploadProgress progress={progress} /> : null}
            <ActionButton
              label={text.chooseAnother}
              icon="swap-horizontal-outline"
              variant="secondary"
              onPress={chooseSource}
              disabled={isUploading}
            />
            <ActionButton
              label={isUploading ? text.sending : text.send}
              onPress={send}
              loading={isUploading}
            />
            {isUploading ? <ActionButton label={text.cancelSend} variant="text" onPress={cancel} /> : null}
          </View>
        ) : (
          <View style={styles.block}>
            <SourceCard
              icon="document-text-outline"
              iconColor={colors.folder.bordeaux.icon}
              tileColor={colors.folder.bordeaux.tile}
              title={text.sources.file.title}
              description={text.sources.file.description}
              onPress={() => select('file')}
            />
            <SourceCard
              icon="image-outline"
              iconColor={colors.folder.jaune.icon}
              tileColor={colors.folder.jaune.tile}
              title={text.sources.gallery.title}
              description={text.sources.gallery.description}
              onPress={() => select('gallery')}
            />
            <SourceCard
              icon="camera-outline"
              iconColor={colors.folder.orange.icon}
              tileColor={colors.folder.orange.tile}
              title={text.sources.camera.title}
              description={text.sources.camera.description}
              onPress={() => select('camera')}
            />
          </View>
        )}

        <View style={styles.info} accessible accessibilityLabel={`${text.formats} ${text.maxSize.replace('{size}', String(MAX_FILE_SIZE_MB))}`}>
          <Ionicons name="information-circle" size={24} color={colors.primary} />
          <View style={styles.infoTexts}>
            <AppText variant="caption">{text.formats}</AppText>
            <AppText variant="caption">{text.maxSize.replace('{size}', String(MAX_FILE_SIZE_MB))}</AppText>
          </View>
        </View>

        <AppText variant="caption" style={styles.note}>
          {text.note}
        </AppText>
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { padding: spacing.lg, gap: spacing.lg },
  block: { gap: spacing.md },
  spacePill: {
    alignSelf: 'flex-start',
    maxWidth: '100%',
    paddingVertical: 4,
    paddingHorizontal: spacing.md,
    borderRadius: radius.pill,
    backgroundColor: colors.peach,
  },
  spacePillText: { color: colors.primary, fontWeight: '600' },
  info: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    padding: spacing.md,
    borderRadius: radius.md,
    backgroundColor: colors.peach,
  },
  infoTexts: { flex: 1, gap: 2 },
  note: { textAlign: 'center' },
});