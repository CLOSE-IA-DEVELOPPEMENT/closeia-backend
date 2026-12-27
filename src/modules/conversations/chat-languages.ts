// Langues proposées dans l'application (sélecteur du chat). Sans langue : le modèle répond dans la
// langue de la question.
export const CHAT_LANGUAGES = ['fr', 'en', 'es', 'pt', 'de', 'it', 'ar'] as const;
export type ChatLanguage = (typeof CHAT_LANGUAGES)[number];

// Nom donné au service de génération (instruction de langue de la réponse).
export const CHAT_LANGUAGE_NAMES: Record<ChatLanguage, string> = {
  fr: 'French',
  en: 'English',
  es: 'Spanish',
  pt: 'Portuguese',
  de: 'German',
  it: 'Italian',
  ar: 'Arabic',
};

const INSUFFICIENT_ANSWERS: Record<ChatLanguage, string> = {
  fr: 'Je ne trouve pas de preuve suffisante dans les documents accessibles pour répondre à cette question.',
  en: 'I cannot find enough evidence in the accessible documents to answer this question.',
  es: 'No encuentro pruebas suficientes en los documentos accesibles para responder a esta pregunta.',
  pt: 'Não encontro provas suficientes nos documentos acessíveis para responder a esta pergunta.',
  de: 'Ich finde in den zugänglichen Dokumenten keine ausreichenden Belege, um diese Frage zu beantworten.',
  it: 'Non trovo prove sufficienti nei documenti accessibili per rispondere a questa domanda.',
  ar: 'لا أجد دليلاً كافياً في المستندات المتاحة للإجابة عن هذا السؤال.',
};

export function insufficientAnswer(language?: ChatLanguage | null): string {
  return INSUFFICIENT_ANSWERS[language ?? 'fr'];
}
