import { useState } from 'react';
import { Pressable, Text, TextInput } from 'react-native';
import { FORMATS, type Format } from '../lib/catalog';
import { useCatalog } from '../lib/useCatalog';
import { colors, Failure, Heading, Loading, Screen, ScrollView, StoryRow, styles } from '../ui';

export default function Explore() {
  const [query, setQuery] = useState('');
  const [format, setFormat] = useState<Format>('all');
  const { items, loading, error, retry } = useCatalog(query.trim(), format);
  return <Screen tabs>
    <ScrollView keyboardShouldPersistTaps="handled" contentContainerStyle={styles.content}>
      <Heading title="Explore" />
      <TextInput value={query} onChangeText={setQuery} placeholder="Find a story..."
        placeholderTextColor={colors.muted} accessibilityLabel="Search stories"
        style={{ color: colors.ink, backgroundColor: colors.surface, borderColor: colors.border, borderWidth: 1, borderRadius: 10, padding: 13 }} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={{ gap: 8 }}>
        {FORMATS.map(item => <Pressable key={item} accessibilityRole="button"
          accessibilityState={{ selected: item === format }} onPress={() => setFormat(item)}
          style={{ paddingHorizontal: 14, paddingVertical: 9, borderRadius: 18, backgroundColor: item === format ? colors.gold : colors.surface }}>
          <Text style={{ color: item === format ? colors.dark : colors.ink, fontWeight: '600' }}>
            {item[0].toUpperCase() + item.slice(1)}
          </Text>
        </Pressable>)}
      </ScrollView>
      {loading ? <Loading /> : error ? <Failure retry={retry} /> : items.length ?
        items.map(story => <StoryRow key={story.id} story={story} />) : <Text style={styles.muted}>No matching stories.</Text>}
    </ScrollView>
  </Screen>;
}
