// Palette Close IA (charte graphique v1.0).
// Bordeaux = structure et sélection · Orange = action · Jaune = preuve · Crème = respiration.
export const palette = {
  bordeaux: '#6A0D1A',
  orange: '#F57C00',
  jaune: '#FBC02D',
  creme: '#FFF8E1',
  peche: '#FFE0B2',
  brun: '#8D6E63',
  // Teintes dérivées (lisibilité et surfaces)
  bordeauxFonce: '#4E0A14',
  encre: '#2B1115',
  brunFonce: '#6D4C41',
  orangeBrule: '#B85000',
  blancChaud: '#FFFDF8',
  sable: '#F3E2C4',
  // Texte posé sur un aplat orange ou jaune : jamais de blanc sur l'orange.
  surOrange: '#3A0A12',
  jauneClair: '#FDE08A',
} as const;

export const colors = {
  background: palette.creme,
  backgroundLight: palette.blancChaud,
  surface: palette.blancChaud,
  surfaceTint: palette.creme,
  white: '#FFFFFF',
  primary: palette.bordeaux,
  primaryDark: palette.bordeaux,
  primaryPressed: palette.bordeauxFonce,
  accent: palette.orange,
  onAccent: palette.surOrange,
  link: palette.orangeBrule,
  proof: palette.jaune,
  proofSoft: palette.jauneClair,
  peach: palette.peche,
  iconInactive: palette.brun,
  textPrimary: palette.encre,
  textSecondary: palette.brunFonce,
  textMuted: palette.brunFonce,
  border: palette.sable,
  borderStrong: '#E8D3B0',
  glow: palette.orange,
  overlay: 'rgba(58, 10, 18, 0.40)',

  // Statuts : toujours avec une icône ou un mot, jamais la couleur seule.
  success: '#1B5E20',
  successSurface: '#E3F4E1',
  info: '#8A4B00', // ambre : « en traitement »
  infoSurface: palette.peche,
  neutralSurface: '#F3E9E0',
  neutral: palette.brunFonce,
  danger: '#B3261E',
  dangerSurface: '#FDE7E4',
  dangerBorder: '#F5C6C2',

  // Tuiles des espaces et des documents, en alternance.
  folder: {
    bordeaux: { tile: palette.bordeaux, icon: '#FFFFFF' },
    orange: { tile: palette.orange, icon: palette.surOrange },
    jaune: { tile: palette.jaune, icon: palette.surOrange },
    brun: { tile: palette.brun, icon: '#FFFFFF' },
  },

  // Formes décoratives (vagues) : démarrage, connexion, présentation, états vides.
  shapes: {
    bordeaux: palette.bordeaux,
    orange: palette.orange,
    jaune: palette.jaune,
    peche: palette.peche,
    jauneSoft: '#FFF3C4',
  },
} as const;
