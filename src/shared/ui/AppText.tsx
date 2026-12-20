import { colors, fontFamilyFor, typography } from '@/themes';
import { StyleSheet, Text, TextProps, TextStyle } from 'react-native';

type Variant = 'brand' | 'tagline' | 'title' | 'body' | 'button' | 'caption' | 'link';
type Props = TextProps & { variant?: Variant };


export function AppText({ variant = 'body', style, ...rest }: Props) {
  const { fontWeight, ...flat } = (StyleSheet.flatten([styles[variant], style]) ?? {}) as TextStyle;
  return <Text style={[flat, { fontFamily: fontFamilyFor(fontWeight) }]} {...rest} />;
}

const styles = StyleSheet.create({
  brand: {
    fontSize: typography.size.brand,
    fontWeight: typography.weight.bold,
    color: colors.primary,
  },
  tagline: {
    fontSize: typography.size.micro,
    fontWeight: typography.weight.semibold,
    color: colors.textSecondary,
    letterSpacing: 1.4,
    textTransform: 'uppercase',
    textAlign: 'center',
  },
  title: {
    fontSize: typography.size.welcome,
    fontWeight: typography.weight.bold,
    color: colors.primary,
  },
  body: {
    fontSize: typography.size.body,
    lineHeight: 21,
    fontWeight: typography.weight.regular,
    color: colors.textSecondary,
    textAlign: 'center',
  },
  button: {
    fontSize: typography.size.button,
    fontWeight: typography.weight.semibold,
    color: colors.textPrimary,
  },
  caption: {
    fontSize: typography.size.caption,
    fontWeight: typography.weight.regular,
    color: colors.textSecondary,
  },
  link: {
    fontSize: typography.size.caption,
    fontWeight: typography.weight.semibold,
    color: colors.link,
  },
});
