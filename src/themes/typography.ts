// Police : Poppins (graisses 400, 500, 600 et 700). Les fichiers sont dans assets/fonts.
export const typography = {
  size: { micro: 11, caption: 13, body: 14, button: 16, welcome: 22, title: 24, brand: 28 },
  weight: { regular: '400', medium: '500', semibold: '600', bold: '700' },
} as const;

export const fontFiles = {
  'Poppins-Regular': require('../../assets/fonts/Poppins-Regular.ttf'),
  'Poppins-Medium': require('../../assets/fonts/Poppins-Medium.ttf'),
  'Poppins-SemiBold': require('../../assets/fonts/Poppins-SemiBold.ttf'),
  'Poppins-Bold': require('../../assets/fonts/Poppins-Bold.ttf'),
};

// Avec une police personnalisée, React Native choisit la graisse par le nom de la famille.
export function fontFamilyFor(weight?: string | number): string {
  switch (String(weight ?? '400')) {
    case '500':
      return 'Poppins-Medium';
    case '600':
      return 'Poppins-SemiBold';
    case '700':
    case 'bold':
      return 'Poppins-Bold';
    default:
      return 'Poppins-Regular';
  }
}
