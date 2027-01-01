/** Même valeur que LLM_MODEL sur le serveur RAG. L'indexation des documents n'en dépend pas. */
export const DEFAULT_AI_MODEL = 'gemini-3.5-flash-lite';

/**
 * Modèles proposés à l'administrateur : gratuits chez Google (décembre 2026) et utilisables
 * avec la même clé. Pour en ajouter un, vérifier d'abord qu'il répond avec cette clé.
 */
export const AI_MODELS = [
  {
    id: DEFAULT_AI_MODEL,
    name: 'Gemini 3.5 Flash-Lite',
    description: 'Modèle par défaut. Rapide et fiable sur les questions simples.',
  },
  {
    id: 'gemini-3.8-flash',
    name: 'Gemini 3.8 Flash',
    description: 'Raisonne mieux, mais plus lent et souvent saturé.',
  },
  {
    id: 'gemini-4-helium',
    name: 'Gemini 4 Helium',
    description: 'Raisonne mieux, mais plus lent et parfois saturé.',
  },
  {
    id: 'gemini-4-hydrogen',
    name: 'Gemini 4 Hydrogen',
    description: 'Raisonne mieux, mais plus lent et souvent saturé.',
  },
  {
    id: 'gemini-3.1-flash-lite',
    name: 'Gemini 3.1 Flash-Lite',
    description: 'Très rapide, mais moins sûr quand il faut faire une déduction.',
  },
] as const;

/** Un changement est conseillé si le modèle actuel dépasse ce taux d'erreurs confirmées. */
export const CHANGE_CRITERION = {
  days: 30,
  minRate: 0.05,
  minErrors: 5,
  minAnswers: 50,
} as const;
