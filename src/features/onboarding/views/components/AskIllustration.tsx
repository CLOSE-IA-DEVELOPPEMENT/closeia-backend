import { AppText, Logo } from '@/shared/ui';
import { colors, softShadow } from '@/themes';
import { Ionicons } from '@expo/vector-icons';
import { StyleSheet, View } from 'react-native';

// Page 1 : des documents (PDF, image) et une bulle de discussion avec l'assistant.
export function AskIllustration() {
  return (
    <View style={styles.panel} accessible={false} importantForAccessibility="no-hide-descendants">
      <View style={[styles.doc, styles.docLeft]}>
        <View style={styles.pdfBadge}>
          <AppText style={styles.pdfText}>PDF</AppText>
        </View>
        <View style={styles.line} />
        <View style={[styles.line, styles.short]} />
      </View>

      <View style={[styles.doc, styles.docCenter]}>
        <View style={styles.photo}>
          <Ionicons name="image" size={34} color={colors.accent} />
        </View>
        <View style={styles.line} />
      </View>

      <View style={[styles.doc, styles.docRight]}>
        <View style={styles.line} />
        <View style={styles.line} />
        <View style={[styles.line, styles.short]} />
      </View>

      <View style={styles.bubble}>
        <Logo size={28} />
        <View style={styles.bubbleLines}>
          <View style={[styles.bubbleLine, { backgroundColor: colors.primary, width: 70 }]} />
          <View style={[styles.bubbleLine, { backgroundColor: colors.accent, width: 44 }]} />
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  panel: {
    width: 300,
    height: 190,
    borderRadius: 24,
    backgroundColor: '#FFF1CC',
    overflow: 'hidden',
  },
  doc: {
    position: 'absolute',
    width: 74,
    height: 92,
    borderRadius: 10,
    padding: 8,
    gap: 6,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
  },
  docLeft: { left: 24, top: 26, transform: [{ rotate: '-8deg' }] },
  docCenter: { left: 112, top: 14, transform: [{ rotate: '3deg' }], width: 80, height: 96 },
  docRight: { left: 202, top: 30, transform: [{ rotate: '8deg' }] },
  pdfBadge: {
    alignSelf: 'flex-start',
    backgroundColor: colors.primary,
    borderRadius: 4,
    paddingHorizontal: 5,
    paddingVertical: 1,
  },
  pdfText: { fontSize: 9, fontWeight: '700', color: colors.white },
  photo: {
    height: 44,
    borderRadius: 6,
    backgroundColor: colors.peach,
    alignItems: 'center',
    justifyContent: 'center',
  },
  line: { height: 5, borderRadius: 3, backgroundColor: colors.peach },
  short: { width: '60%' },
  bubble: {
    position: 'absolute',
    left: 66,
    top: 118,
    width: 176,
    height: 52,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    paddingHorizontal: 12,
    borderRadius: 16,
    backgroundColor: colors.surface,
    borderWidth: 1,
    borderColor: colors.border,
    ...softShadow,
  },
  bubbleLines: { gap: 6 },
  bubbleLine: { height: 6, borderRadius: 3 },
});
