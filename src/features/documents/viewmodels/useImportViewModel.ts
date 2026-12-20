import { useCallback, useEffect, useRef, useState } from 'react';
import { validateFile } from '../config/importRules';
import { uploadDocument } from '../services/documentService';
import { pickFile } from '../services/filePickerService';
import {
    isUploadCancelled,
    isUploadError,
    type ImportErrorKind,
    type ImportSource,
    type PickedFile,
} from '../models/import.types';

export function useImportViewModel(spaceId: string) {
  const [file, setFile] = useState<PickedFile | null>(null);
  const [error, setError] = useState<ImportErrorKind | null>(null);
  const [progress, setProgress] = useState(0);
  const [isUploading, setIsUploading] = useState(false);
  const [uploaded, setUploaded] = useState(false);

  const abortRef = useRef<AbortController | null>(null);
  const busyRef = useRef(false); // évite deux sélections ou deux envois en même temps

  // Si on quitte l'écran, on interrompt un envoi éventuellement en cours.
  useEffect(() => () => abortRef.current?.abort(), []);

  const select = useCallback(async (source: ImportSource) => {
    if (busyRef.current) return;
    busyRef.current = true;
    setError(null);
    try {
      const result = await pickFile(source);
      if (result.kind === 'cancelled') return;
      if (result.kind === 'permission_denied') {
        setError('camera_denied');
        return;
      }
      const problem = validateFile(result.file);
      if (problem) {
        setFile(null);
        setError(problem);
        return;
      }
      setFile(result.file);
    } catch (e) {
      if (__DEV__) console.warn('[import] sélection impossible :', e);
      setError('unknown');
    } finally {
      busyRef.current = false;
    }
  }, []);

  const send = useCallback(async () => {
    if (!file || busyRef.current) return;
    busyRef.current = true;
    const controller = new AbortController();
    abortRef.current = controller;
    setError(null);
    setProgress(0);
    setIsUploading(true);
    try {
      await uploadDocument(spaceId, file, { signal: controller.signal, onProgress: setProgress });
      setUploaded(true);
    } catch (e) {
      if (!isUploadCancelled(e)) {
        setError(isUploadError(e) && e.kind !== 'cancelled' ? e.kind : 'unknown');
      }
    } finally {
      abortRef.current = null;
      busyRef.current = false;
      setIsUploading(false);
    }
  }, [file, spaceId]);

  const cancel = useCallback(() => {
    abortRef.current?.abort();
  }, []);

  return { file, error, progress, isUploading, uploaded, select, send, cancel };
}