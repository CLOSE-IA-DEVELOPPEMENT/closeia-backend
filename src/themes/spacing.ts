export const spacing = { xs: 4, sm: 8, md: 16, lg: 24, xl: 32, xxl: 48 } as const;
export const radius = { sm: 12, md: 16, lg: 24, band: 26, pill: 999 } as const;

// Ombre douce teintée de bordeaux (charte : décalage vertical 6 px, flou 16 px).
export const softShadow = {
  shadowColor: '#6A0D1A',
  shadowOpacity: 0.1,
  shadowRadius: 12,
  shadowOffset: { width: 0, height: 6 },
  elevation: 4,
} as const;
