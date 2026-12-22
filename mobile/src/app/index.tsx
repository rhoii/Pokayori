import { router } from 'expo-router';
import { Pressable, Text, View } from 'react-native';
import { useCatalog } from '../lib/useCatalog';
import { Action, colors, Cover, Failure, Heading, Loading, Screen, ScrollView, StoryRow, styles } from '../ui';

export default function Home() {
  const { items, loading, error, retry } = useCatalog('', 'all');
  const featured = items[0];
  return <Screen tabs>
    <ScrollView contentContainerStyle={styles.content}>
      <Heading title="Pokayori" subtitle="Your cozy story library" />
      {loading && !featured ? <Loading /> : error ? <Failure retry={retry} /> : featured ? <>
        <Pressable accessibilityRole="button"
          onPress={() => router.push({ pathname: '/story/[id]', params: { id: featured.id } })}
          style={{ backgroundColor: colors.raised, borderRadius: 16, padding: 14, flexDirection: 'row', gap: 16, alignItems: 'center' }}>
          <Cover story={featured} large />
          <View style={{ flex: 1, gap: 8 }}>
            <Text style={styles.muted}>Featured · {featured.mediaType}</Text>
            <Text style={styles.section}>{featured.title}</Text>
            <Text numberOfLines={4} style={styles.muted}>{featured.synopsis}</Text>
          </View>
        </Pressable>
        <Text style={styles.section}>Browse stories</Text>
        {items.slice(1).map(story => <StoryRow key={story.id} story={story} />)}
        <Action label="Explore catalog" onPress={() => router.push('/explore')} />
      </> : <Text style={styles.muted}>No stories found.</Text>}
    </ScrollView>
  </Screen>;
}
