import { router, usePathname } from 'expo-router';
import React, { useState } from 'react';
import { ActivityIndicator, Image, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import type { Story } from './lib/catalog';

export const colors = {
  bg: '#17110e', surface: '#261b15', raised: '#33241b', border: '#503824',
  ink: '#f4e4cb', muted: '#c1a78c', gold: '#e8a65c', dark: '#21130e',
};

export function Screen({ children, tabs = false }: { children: React.ReactNode; tabs?: boolean }) {
  const path = usePathname();
  return <SafeAreaView style={styles.safe} edges={['top', 'left', 'right', 'bottom']}>
    <View style={styles.body}>{children}</View>
    {tabs && <View style={styles.tabBar}>
      {([['/', 'Home'], ['/explore', 'Explore'], ['/shelf', 'My Shelf']] as const).map(([href, label]) =>
        <Pressable key={href} accessibilityRole="tab" accessibilityState={{ selected: path === href }}
          onPress={() => { if (path !== href) router.replace(href); }}
          style={[styles.tab, path === href && styles.activeTab]}>
          <Text style={[styles.tabText, path === href && { color: colors.gold }]}>{label}</Text>
        </Pressable>)}
    </View>}
  </SafeAreaView>;
}

export function Heading({ title, subtitle }: { title: string; subtitle?: string }) {
  return <View style={styles.heading}>
    <Text style={styles.title}>{title}</Text>
    {subtitle ? <Text style={styles.muted}>{subtitle}</Text> : null}
  </View>;
}

export function Action({ label, onPress }: { label: string; onPress: () => void }) {
  return <Pressable accessibilityRole="button" onPress={onPress} style={styles.action}>
    <Text style={styles.actionText}>{label}</Text>
  </Pressable>;
}

export function Cover({ story, large = false }: { story: Story; large?: boolean }) {
  const uri = story.coverImage?.startsWith('https://') ? story.coverImage : null;
  const [failedUri, setFailedUri] = useState<string | null>(null);
  return uri && uri !== failedUri ? <Image alt="" source={{ uri }} resizeMode="cover" onError={() => setFailedUri(uri)} style={large ? styles.largeCover : styles.cover} />
    : <View style={[large ? styles.largeCover : styles.cover, styles.placeholder]}>
      <Text style={{ color: colors.gold, fontSize: 20 }}>P</Text>
    </View>;
}

export function StoryRow({ story }: { story: Story }) {
  return <Pressable accessibilityRole="button"
    onPress={() => router.push({ pathname: '/story/[id]', params: { id: story.id } })}
    style={styles.storyRow}>
    <Cover story={story} />
    <View style={{ flex: 1, gap: 5 }}>
      <Text style={styles.storyTitle}>{story.title}</Text>
      <Text style={styles.muted}>{story.mediaType.toUpperCase()}{story.year ? ' · ' + story.year : ''}</Text>
    </View>
    <Text style={{ color: colors.gold, fontSize: 20 }}>›</Text>
  </Pressable>;
}

export function Loading() {
  return <View style={styles.center}><ActivityIndicator color={colors.gold} /></View>;
}

export function Failure({ retry }: { retry: () => void }) {
  return <View style={styles.center}><Text style={styles.muted}>Couldn’t load stories.</Text><Action label="Try again" onPress={retry} /></View>;
}

export { ScrollView, styles };
const styles = StyleSheet.create({
  safe: { flex: 1, backgroundColor: colors.bg },
  body: { flex: 1 },
  content: { padding: 18, gap: 14 },
  heading: { gap: 5, marginBottom: 6 },
  title: { color: colors.ink, fontFamily: 'serif', fontSize: 32, fontWeight: '600' },
  section: { color: colors.ink, fontFamily: 'serif', fontSize: 22, fontWeight: '600' },
  storyTitle: { color: colors.ink, fontFamily: 'serif', fontSize: 18, fontWeight: '600' },
  muted: { color: colors.muted, fontSize: 14, lineHeight: 20 },
  tabBar: { flexDirection: 'row', borderTopWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  tab: { flex: 1, paddingVertical: 16, alignItems: 'center', borderTopWidth: 2, borderColor: 'transparent' },
  activeTab: { borderColor: colors.gold },
  tabText: { color: colors.muted, fontWeight: '600' },
  action: { backgroundColor: colors.gold, paddingHorizontal: 18, paddingVertical: 12, borderRadius: 10, alignItems: 'center' },
  actionText: { color: colors.dark, fontWeight: '700', fontSize: 15 },
  storyRow: { flexDirection: 'row', alignItems: 'center', gap: 14, padding: 10, backgroundColor: colors.surface, borderRadius: 12 },
  cover: { width: 54, height: 78, borderRadius: 6, backgroundColor: colors.raised },
  largeCover: { width: 124, height: 180, borderRadius: 9, backgroundColor: colors.raised },
  placeholder: { alignItems: 'center', justifyContent: 'center' },
  center: { padding: 24, alignItems: 'center', gap: 12 },
});
