import type { AnimeSeasonEntry, StoryItem, StoryRelation } from '@/types/story';
import { explicitSeason } from '@/lib/media/animeSeasonMetadata';

type RelationData = { media: StoryItem | null; relations: StoryRelation[]; relatedItems: StoryItem[] };
type Node = Pick<AnimeSeasonEntry, 'id' | 'title' | 'coverImage' | 'format'> & { number: number | null };

function partNumber(title: string): number | null {
  const match = title.match(/\b(?:part|cour)\s+(\d+)\b|\b(\d+)(?:st|nd|rd|th)\s+(?:part|cour)\b/i);
  return match ? Number(match[1] ?? match[2]) || null : null;
}

function groupFor(format: string | null): AnimeSeasonEntry['group'] {
  if (format === 'TV' || format === 'ONA') return 'season';
  if (format === 'MOVIE') return 'movie';
  if (format === 'OVA') return 'ova';
  if (format === 'SPECIAL') return 'special';
  if (format === 'TV_SHORT') return 'short';
  return 'unknown';
}

export function seasonEntryLabel(node: AnimeSeasonEntry): string {
  if (node.group === 'season') return node.season ? `Season ${node.season}` : 'Unnumbered series';
  return { special: 'Special', movie: 'Movie', ova: 'OVA', 'spin-off': 'Spin-off', short: 'Short anime', unknown: 'Related title' }[node.group];
}

export function seasonSelectOptions(entries: AnimeSeasonEntry[]) {
  const groups: Record<AnimeSeasonEntry['group'], string> = {
    season: '', special: 'Specials', movie: 'Movies', ova: 'OVAs', 'spin-off': 'Spin-offs', short: 'Short anime', unknown: 'Other titles',
  };
  const order: AnimeSeasonEntry['group'][] = ['season', 'special', 'movie', 'ova', 'spin-off', 'short', 'unknown'];
  return [...entries].sort((a, b) => order.indexOf(a.group) - order.indexOf(b.group) ||
    (a.season ?? Infinity) - (b.season ?? Infinity) || (a.part ?? 0) - (b.part ?? 0))
    .map((node) => ({ value: node.id, label: seasonEntryLabel(node), description: node.title,
      group: groups[node.group] || undefined }));
}

function entry(node: Node, group = groupFor(node.format)): AnimeSeasonEntry {
  const { number, ...rest } = node;
  return { ...rest, group, season: group === 'season' ? number : null,
    part: group === 'season' ? partNumber(node.title) : null };
}

/** Follow only provider-confirmed prequel/sequel edges between TV releases. */
export async function resolveAnimeSeasons(
  initial: RelationData,
  fetchRelations: (id: string) => Promise<RelationData | null>,
  limit = 16
): Promise<AnimeSeasonEntry[]> {
  if (!initial.media) return [];
  const nodes = new Map<string, AnimeSeasonEntry>();
  const conflicts = new Set<string>();
  const next = new Map<string, Set<string>>();
  const previous = new Map<string, Set<string>>();
  const addNode = (item: StoryItem | StoryRelation) => {
    if (item.animeSeasonConflict) conflicts.add(item.id);
    const node = entry({ id: item.id, title: item.title, coverImage: item.coverImage, format: item.animeFormat ?? null,
      number: item.animeSeasonNumber === undefined ? explicitSeason(item.title) : item.animeSeasonNumber });
    if (!nodes.has(node.id)) nodes.set(node.id, node);
    return nodes.get(node.id)!;
  };
  const root = addNode(initial.media);
  if (root.group === 'season' && initial.relations.some((relation) =>
    relation.mediaType === 'anime' && relation.relationType === 'PARENT')) {
    root.group = 'spin-off';
    root.season = null;
    root.part = null;
    nodes.set(root.id, root);
  }
  const queue: { id: string; data: Promise<RelationData | null> }[] = [{ id: root.id, data: Promise.resolve(initial) }];
  const visited = new Set([root.id]);
  const deadline = Date.now() + 6000;
  function load(id: string): Promise<RelationData | null> {
    const remaining = deadline - Date.now();
    if (remaining <= 0) return Promise.resolve(null);
    let timer: ReturnType<typeof setTimeout>;
    const timeout = new Promise<null>((resolve) => { timer = setTimeout(() => resolve(null), remaining); });
    return Promise.race([fetchRelations(id).catch(() => null), timeout]).finally(() => clearTimeout(timer));
  }
  let complete = true;
  function edge(from: string, to: string) {
    if (!next.has(from)) next.set(from, new Set());
    if (!previous.has(to)) previous.set(to, new Set());
    next.get(from)!.add(to);
    previous.get(to)!.add(from);
  }
  for (let index = 0; index < queue.length; index++) {
    const task = queue[index];
    const data = await task.data;
    if (!data?.media) { complete = false; continue; }
    for (const relation of data.relations) {
      if (relation.mediaType !== 'anime' || relation.id === task.id) continue;
      const isChain = relation.relationType === 'PREQUEL' || relation.relationType === 'SEQUEL';
      const isSide = relation.relationType === 'SIDE_STORY' || relation.relationType === 'SPIN_OFF';
      if (task.id === root.id && root.group !== 'season' && relation.relationType === 'PARENT') {
        const parent = addNode(relation);
        if (parent.group === 'season' && !visited.has(parent.id) && visited.size < limit) {
          visited.add(parent.id);
          queue.push({ id: parent.id, data: load(parent.id) });
        } else if (parent.group === 'season' && !visited.has(parent.id)) complete = false;
        continue;
      }
      if (!isChain && !isSide) continue;
      const node = addNode(relation);
      if (isSide) {
        if (!visited.has(node.id) && (node.group === 'season' || node.group === 'unknown')) {
          nodes.set(node.id, { ...node, group: 'spin-off', season: null, part: null });
        }
        continue;
      }
      const bridge = (group: AnimeSeasonEntry['group'] | undefined) =>
        group === 'season' || group === 'movie' || group === 'ova' || group === 'special';
      if (!bridge(node.group) || !bridge(nodes.get(task.id)?.group)) {
        if (node.group === 'unknown') complete = false;
        continue;
      }
      if (relation.relationType === 'SEQUEL') edge(task.id, node.id);
      else edge(node.id, task.id);
      if (!visited.has(node.id)) {
        if (visited.size >= limit) { complete = false; continue; }
        visited.add(node.id);
        queue.push({ id: node.id, data: load(node.id) });
      }
    }
  }
  const chainNodes = [...nodes.values()].filter((node) => node.group === 'season' && visited.has(node.id));
  const seasonNext = new Map<string, Set<string>>();
  const seasonPrevious = new Map<string, Set<string>>();
  for (const node of chainNodes) {
    const pending = [...(next.get(node.id) ?? [])];
    const seen = new Set<string>();
    while (pending.length) {
      const id = pending.pop()!;
      if (seen.has(id)) continue;
      seen.add(id);
      if (nodes.get(id)?.group !== 'season') {
        pending.push(...(next.get(id) ?? []));
        continue;
      }
      if (!seasonNext.has(node.id)) seasonNext.set(node.id, new Set());
      if (!seasonPrevious.has(id)) seasonPrevious.set(id, new Set());
      seasonNext.get(node.id)!.add(id);
      seasonPrevious.get(id)!.add(node.id);
    }
  }
  const roots = chainNodes.filter((node) => !seasonPrevious.get(node.id)?.size);
  const linear = complete && !chainNodes.some((node) => conflicts.has(node.id)) && roots.length === 1 &&
    chainNodes.every((node) => (seasonNext.get(node.id)?.size ?? 0) <= 1 && (seasonPrevious.get(node.id)?.size ?? 0) <= 1);
  let ordered: AnimeSeasonEntry[] = [];
  if (linear) {
    const seen = new Set<string>();
    let cursor: string | undefined = roots[0].id;
    while (cursor && !seen.has(cursor)) {
      seen.add(cursor);
      ordered.push(nodes.get(cursor)!);
      cursor = [...(seasonNext.get(cursor) ?? [])][0];
    }
    if (ordered.length !== chainNodes.length || cursor) ordered = [];
  }
  if (ordered.length) {
    const offsets = [0];
    for (let i = 1; i < ordered.length; i++) {
      offsets.push(offsets[i - 1] + (ordered[i].part && ordered[i].part! > 1 ? 0 : 1));
    }
    const anchors = ordered.flatMap((node, i) => node.season ? [node.season - offsets[i]] : []);
    const start = anchors[0] ?? (ordered[0].part && ordered[0].part! > 1 ? 0 : 1);
    if (start > 0 && anchors.every((anchor) => anchor === start)) {
      ordered = ordered.map((node, i) => ({ ...node, season: start + offsets[i] }));
    } else ordered = [];
  }
  const orderedIds = new Set(ordered.map((node) => node.id));
  return [...ordered, ...[...nodes.values()].filter((node) => !orderedIds.has(node.id))];
}
