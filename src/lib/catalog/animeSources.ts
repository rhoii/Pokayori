import type { StoryItem, StoryRelation } from '@/types/story';
import type { fetchAniListMediaWithRelations } from '@/lib/api/anilist';
import { extractAniListNumericId } from '@/lib/api/anilist';

type AnimeRelations = Awaited<ReturnType<typeof fetchAniListMediaWithRelations>>;

// Follow provider-confirmed prequels to find the original source of later seasons.
export async function findAnimeSources(
  id: number,
  initial: AnimeRelations,
  fetchRelations: typeof fetchAniListMediaWithRelations
): Promise<{ relations: StoryRelation[]; items: StoryItem[] }> {
  const queue = [{ id, data: initial }];
  const visited = new Set<number>([id]);
  const relations = new Map<string, StoryRelation>();
  const items = new Map<string, StoryItem>();

  for (let index = 0; index < queue.length && index < 6; index++) {
    const { data } = queue[index];
    for (const relation of data.relations) {
      if (relation.mediaType !== 'manga' && relation.mediaType !== 'manhwa') continue;
      if (!['SOURCE', 'ADAPTATION', 'PARENT'].includes(relation.relationType)) continue;
      const item = data.relatedItems.find((story) => story.id === relation.id);
      if (!item) continue;
      relations.set(relation.id, { ...relation, relationType: 'SOURCE', relationLabel: 'Original source' });
      items.set(item.id, item);
    }
    if (relations.size || index === 5) continue;
    const predecessors = data.relations.filter((relation) =>
      relation.mediaType === 'anime' && ['PREQUEL', 'PARENT'].includes(relation.relationType)
    );
    for (const predecessor of predecessors) {
      const nextId = extractAniListNumericId(predecessor.id);
      if (!nextId || visited.has(nextId) || visited.size >= 6) continue;
      visited.add(nextId);
      const next = await fetchRelations(nextId);
      queue.push({ id: nextId, data: next });
    }
  }
  return { relations: [...relations.values()], items: [...items.values()] };
}
