import { router } from 'expo-router';
import { Text } from 'react-native';
import { useMobileShelf } from '../lib/shelf';
import { Action, Heading, Loading, Screen, ScrollView, StoryRow, styles } from '../ui';

export default function Shelf() {
  const { stories, ready } = useMobileShelf();
  return <Screen tabs>
    <ScrollView contentContainerStyle={styles.content}>
      <Heading title="My Shelf" subtitle={ready ? stories.length + (stories.length === 1 ? ' story' : ' stories') : undefined} />
      {!ready ? <Loading /> : stories.length ?
        stories.map(story => <StoryRow key={story.id} story={story} />) : <>
          <Text style={styles.muted}>Your shelf is empty. Save a story to keep it here.</Text>
          <Action label="Explore stories" onPress={() => router.push('/explore')} />
        </>}
    </ScrollView>
  </Screen>;
}
