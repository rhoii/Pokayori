import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useState } from 'react';
import { Pressable, Text, View } from 'react-native';
import { getStory, type Story } from '../../lib/catalog';
import { useMobileShelf } from '../../lib/shelf';
import { Action, colors, Cover, Failure, Loading, Screen, ScrollView, styles } from '../../ui';

export default function StoryDetails() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const [result, setResult] = useState<{ key: string; story: Story | null; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([id, attempt]);
  const story = result?.key === key ? result.story : null;
  const error = result?.key === key && result.error;
  const { stories, ready, toggle } = useMobileShelf();
  useEffect(() => {
    if (!id) return;
    const controller = new AbortController();
    getStory(id, controller.signal).then(value => {
      if (!controller.signal.aborted) setResult({ key, story: value, error: false });
    }).catch(() => { if (!controller.signal.aborted) setResult({ key, story: null, error: true }); });
    return () => controller.abort();
  }, [id, key]);
  const saved = stories.some(item => item.id === id);
  const reading = story?.mediaType === 'manga' || story?.mediaType === 'manhwa';
  return <Screen>
    <ScrollView contentContainerStyle={styles.content}>
      <Pressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/')}>
        <Text style={{ color: colors.gold, paddingVertical: 8 }}>‹ Back</Text>
      </Pressable>
      {error ? <Failure retry={() => setAttempt(value => value + 1)} /> : !story ? <Loading /> : <>
        <View style={{ flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Cover story={story} large />
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={styles.title}>{story.title}</Text>
            <Text style={styles.muted}>{story.mediaType.toUpperCase()}{story.year ? ' · ' + story.year : ''}</Text>
            {story.rating ? <Text style={{ color: colors.gold }}>★ {story.rating.toFixed(1)}</Text> : null}
          </View>
        </View>
        <Action label={reading ? 'Read' : 'Watch'} onPress={() => router.push({ pathname: '/view', params: { id: story.id, title: story.title } })} />
        <Pressable disabled={!ready} accessibilityRole="button" onPress={() => toggle(story)}
          style={{ padding: 12, alignItems: 'center', borderWidth: 1, borderColor: colors.border, borderRadius: 10 }}>
          <Text style={{ color: colors.gold, fontWeight: '600' }}>{saved ? 'Remove from My Shelf' : 'Save to My Shelf'}</Text>
        </Pressable>
        <Text style={styles.section}>About</Text>
        <Text style={{ color: colors.ink, lineHeight: 24 }}>{story.synopsis || 'No synopsis available.'}</Text>
        <Text style={styles.muted}>{Array.isArray(story.genres) ? story.genres.join(' · ') : ''}</Text>
      </>}
    </ScrollView>
  </Screen>;
}
