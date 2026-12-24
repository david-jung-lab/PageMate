import React from 'react';
import {
  View, Text, ScrollView, TouchableOpacity, StyleSheet, SafeAreaView, StatusBar,
} from 'react-native';
import { router } from 'expo-router';
import { colors, spacing, fontSize } from '../theme/tokens';
import { OPERATOR_EMAIL, OPERATOR_NAME } from '../constants';
import PMIcon from './ui/PMIcon';

interface LegalText {
  title: string;
  intro: string;
  updated: string;
  sections: { title: string; body: string }[];
}

const fill = (text: string) =>
  text.replace('{{name}}', OPERATOR_NAME).replace('{{email}}', OPERATOR_EMAIL);

/** 약관·개인정보처리방침. 원문은 legal/*.json 이고 웹 페이지(deploy/site)도 같은 파일로 만든다. */
export default function LegalDocument({ doc }: { doc: LegalText }) {
  return (
    <SafeAreaView style={styles.safe}>
      <StatusBar barStyle="dark-content" backgroundColor={colors.bg} />
      <View style={styles.header}>
        <TouchableOpacity onPress={() => router.back()} style={styles.backBtn} activeOpacity={0.7}>
          <PMIcon name="chevronLeft" size={22} color={colors.text} />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>{doc.title}</Text>
        <View style={styles.headerRight} />
      </View>

      <ScrollView style={styles.scroll} contentContainerStyle={styles.content}>
        {!!doc.intro && <Text style={styles.intro}>{doc.intro}</Text>}
        <Text style={styles.updated}>{doc.updated}</Text>
        {doc.sections.map((s) => (
          <View key={s.title} style={styles.section}>
            <Text style={styles.sectionTitle}>{s.title}</Text>
            <Text style={styles.sectionBody}>{fill(s.body)}</Text>
          </View>
        ))}
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.s4,
    paddingVertical: 12,
    borderBottomWidth: 1,
    borderBottomColor: colors.border,
    backgroundColor: colors.surface,
  },
  backBtn: { padding: 4 },
  headerTitle: { fontSize: fontSize.body, fontWeight: '700', color: colors.text },
  headerRight: { width: 30 },
  scroll: { flex: 1 },
  content: { padding: spacing.s5, gap: 24, paddingBottom: 48 },
  intro: { fontSize: fontSize.small, color: colors.textSecondary, lineHeight: 22 },
  updated: { fontSize: fontSize.caption, color: colors.textTertiary },
  section: { gap: 8 },
  sectionTitle: { fontSize: fontSize.small, fontWeight: '700', color: colors.text },
  sectionBody: { fontSize: fontSize.small, color: colors.textSecondary, lineHeight: 22 },
});
