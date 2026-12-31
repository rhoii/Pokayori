import type { MediaType } from '@/types/story';

export interface AnimeMangaCheckpoint {
  aniListId?: number;
  titles: string[];
  seasonLabel: string;
  isMovie?: boolean;
  episodes?: number;
  endsAtChapter: number;
  continueChapter: number;
  endsAtVolume?: number | null;
  continueVolume?: number | null;
}

const ANIME_MANGA_CHECKPOINTS: AnimeMangaCheckpoint[] = [
  // SPY x FAMILY
  { aniListId: 140960, titles: ['spy x family', 'spy×family'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 17, continueChapter: 18 },
  { aniListId: 142838, titles: ['spy x family cour 2', 'spy x family part 2', 'spy×family cour 2'], seasonLabel: 'Season 1 Part 2', episodes: 13, endsAtChapter: 37, continueChapter: 38 },
  { aniListId: 158927, titles: ['spy x family season 2', 'spy×family season 2'], seasonLabel: 'Season 2', episodes: 12, endsAtChapter: 59, continueChapter: 60 },
  { titles: ['spy x family season 3', 'spy×family season 3', 'spy x family 3rd season'], seasonLabel: 'Season 3', endsAtChapter: 87, continueChapter: 88 },

  // Frieren, Solo Leveling, Tower of God, Apothecary Diaries
  { aniListId: 154587, titles: ["frieren: beyond journey's end", 'sousou no frieren'], seasonLabel: 'Season 1', episodes: 28, endsAtChapter: 60, continueChapter: 61 },
  { titles: ["frieren: beyond journey's end season 2", 'sousou no frieren 2nd season', 'sousou no frieren season 2'], seasonLabel: 'Season 2', endsAtChapter: 80, continueChapter: 81 },
  { aniListId: 151807, titles: ['solo leveling', 'ore dake level up na ken'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 45, continueChapter: 46 },
  { titles: ['solo leveling season 2 -arise from the shadow-', 'solo leveling season 2', 'ore dake level up na ken: arise from the shadow'], seasonLabel: 'Season 2', episodes: 13, endsAtChapter: 110, continueChapter: 111 },
  { aniListId: 115230, titles: ['tower of god', 'kami no tou'], seasonLabel: 'Season 1', episodes: 13, endsAtChapter: 79, continueChapter: 80 },
  { titles: ['tower of god season 2', 'kami no tou: ouji no kikan'], seasonLabel: 'Season 2', episodes: 26, endsAtChapter: 190, continueChapter: 191 },
  { aniListId: 161645, titles: ['the apothecary diaries', 'kusuriya no hitorigoto'], seasonLabel: 'Season 1', episodes: 24, endsAtChapter: 40, continueChapter: 41 },
  { titles: ['the apothecary diaries season 2', 'kusuriya no hitorigoto 2nd season'], seasonLabel: 'Season 2', episodes: 24, endsAtChapter: 79, continueChapter: 80 },

  // Dandadan, Chainsaw Man, Jujutsu Kaisen
  { aniListId: 171018, titles: ['dan da dan', 'dandadan'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 33, continueChapter: 34 },
  { titles: ['dan da dan season 2', 'dandadan season 2', 'dan da dan 2nd season'], seasonLabel: 'Season 2', episodes: 12, endsAtChapter: 71, continueChapter: 72 },
  { aniListId: 127230, titles: ['chainsaw man'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 38, continueChapter: 39 },
  { titles: ['chainsaw man – the movie: reze arc', 'chainsaw man - the movie: reze arc', 'chainsaw man the movie: reze arc', 'gekijouban chainsaw man: reze-hen'], seasonLabel: 'Reze Arc Movie', isMovie: true, endsAtChapter: 52, continueChapter: 53 },
  { aniListId: 113415, titles: ['jujutsu kaisen'], seasonLabel: 'Season 1', episodes: 24, endsAtChapter: 63, continueChapter: 64 },
  { aniListId: 145064, titles: ['jujutsu kaisen season 2', 'jujutsu kaisen 2nd season'], seasonLabel: 'Season 2', episodes: 23, endsAtChapter: 137, continueChapter: 138 },
  { titles: ['jujutsu kaisen season 3', 'jujutsu kaisen 3rd season', 'jujutsu kaisen: the culling game', 'jujutsu kaisen: the culling game part 1', 'jujutsu kaisen season 3: the culling game part 1', 'jujutsu kaisen season 3: the culling game', 'jujutsu kaisen: shimetsu kaiyuu'], seasonLabel: 'Season 3', endsAtChapter: 181, continueChapter: 181 },

  // Demon Slayer
  { aniListId: 101922, titles: ['demon slayer: kimetsu no yaiba', 'kimetsu no yaiba'], seasonLabel: 'Season 1', episodes: 26, endsAtChapter: 53, continueChapter: 54 },
  { titles: ['demon slayer -kimetsu no yaiba- the movie: mugen train', 'demon slayer: kimetsu no yaiba - the movie: mugen train', 'demon slayer: kimetsu no yaiba the movie: mugen train', 'kimetsu no yaiba: mugen ressha-hen'], seasonLabel: 'Mugen Train Movie', isMovie: true, endsAtChapter: 66, continueChapter: 67 },
  { titles: ['demon slayer: kimetsu no yaiba mugen train arc'], seasonLabel: 'Mugen Train Arc', episodes: 7, endsAtChapter: 66, continueChapter: 67 },
  { aniListId: 142329, titles: ['demon slayer: kimetsu no yaiba entertainment district arc', 'kimetsu no yaiba: yuukaku-hen'], seasonLabel: 'Entertainment District', episodes: 11, endsAtChapter: 97, continueChapter: 98 },
  { aniListId: 145139, titles: ['demon slayer: kimetsu no yaiba swordsmith village arc', 'kimetsu no yaiba: katanakaji no sato-hen'], seasonLabel: 'Swordsmith Village', episodes: 11, endsAtChapter: 127, continueChapter: 128 },
  { aniListId: 166240, titles: ['demon slayer: kimetsu no yaiba hashira training arc', 'kimetsu no yaiba: hashira geiko-hen'], seasonLabel: 'Hashira Training', episodes: 8, endsAtChapter: 139, continueChapter: 140 },

  // Attack on Titan
  { aniListId: 16498, titles: ['attack on titan', 'shingeki no kyojin'], seasonLabel: 'Season 1', episodes: 25, endsAtChapter: 33, continueChapter: 34 },
  { aniListId: 20958, titles: ['attack on titan season 2', 'shingeki no kyojin season 2'], seasonLabel: 'Season 2', episodes: 12, endsAtChapter: 50, continueChapter: 51 },
  { aniListId: 99147, titles: ['attack on titan season 3', 'shingeki no kyojin season 3'], seasonLabel: 'Season 3', episodes: 12, endsAtChapter: 72, continueChapter: 73 },
  { aniListId: 104578, titles: ['attack on titan season 3 part 2', 'shingeki no kyojin season 3 part 2'], seasonLabel: 'Season 3 Part 2', episodes: 10, endsAtChapter: 90, continueChapter: 91 },
  { titles: ['attack on titan final season', 'shingeki no kyojin: the final season'], seasonLabel: 'Final Season Part 1', episodes: 16, endsAtChapter: 116, continueChapter: 117 },
  { titles: ['attack on titan final season part 2', 'shingeki no kyojin: the final season part 2'], seasonLabel: 'Final Season Part 2', episodes: 12, endsAtChapter: 130, continueChapter: 131 },

  // My Hero Academia
  { titles: ['my hero academia', 'boku no hero academia'], seasonLabel: 'Season 1', episodes: 13, endsAtChapter: 21, continueChapter: 22 },
  { titles: ['my hero academia season 2', 'boku no hero academia 2'], seasonLabel: 'Season 2', episodes: 25, endsAtChapter: 69, continueChapter: 70 },
  { titles: ['my hero academia season 3', 'boku no hero academia 3'], seasonLabel: 'Season 3', episodes: 25, endsAtChapter: 124, continueChapter: 125 },
  { titles: ['my hero academia season 4', 'boku no hero academia 4'], seasonLabel: 'Season 4', episodes: 25, endsAtChapter: 190, continueChapter: 191 },
  { titles: ['my hero academia season 5', 'boku no hero academia 5'], seasonLabel: 'Season 5', episodes: 25, endsAtChapter: 257, continueChapter: 258 },
  { titles: ['my hero academia season 6', 'boku no hero academia 6'], seasonLabel: 'Season 6', episodes: 25, endsAtChapter: 328, continueChapter: 329 },
  { titles: ['my hero academia season 7', 'boku no hero academia 7'], seasonLabel: 'Season 7', episodes: 21, endsAtChapter: 398, continueChapter: 399 },

  // Mob Psycho 100, Vinland Saga, One-Punch Man
  { aniListId: 21507, titles: ['mob psycho 100'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 50, continueChapter: 51 },
  { titles: ['mob psycho 100 ii', 'mob psycho 100 season 2'], seasonLabel: 'Season 2', episodes: 13, endsAtChapter: 91, continueChapter: 92 },
  { titles: ['vinland saga'], seasonLabel: 'Season 1', episodes: 24, endsAtChapter: 54, continueChapter: 55 },
  { titles: ['vinland saga season 2'], seasonLabel: 'Season 2', episodes: 24, endsAtChapter: 100, continueChapter: 101 },
  { titles: ['one-punch man', 'one punch man'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 37, continueChapter: 38 },
  { titles: ['one-punch man season 2', 'one punch man season 2', 'one-punch man 2'], seasonLabel: 'Season 2', episodes: 12, endsAtChapter: 84, continueChapter: 85 },
  { titles: ['one-punch man season 3', 'one punch man season 3', 'one-punch man 3'], seasonLabel: 'Season 3', endsAtChapter: 115, continueChapter: 116 },

  // Classics & Long-Running
  { titles: ['hunter x hunter (2011)', 'hunter x hunter'], seasonLabel: '2011 Series', episodes: 148, endsAtChapter: 339, continueChapter: 340 },
  { titles: ['black clover'], seasonLabel: 'Season 1', episodes: 170, endsAtChapter: 270, continueChapter: 270 },
  { titles: ['black clover season 2', 'black clover 2nd season', 'black clover 2'], seasonLabel: 'Season 2', episodes: 13, endsAtChapter: 333, continueChapter: 334 },
  { titles: ['bleach'], seasonLabel: 'Original Series', episodes: 366, endsAtChapter: 479, continueChapter: 480 },
  { titles: ['bleach: thousand-year blood war', 'bleach: sennen kessen-hen'], seasonLabel: 'TYBW Part 1', episodes: 13, endsAtChapter: 542, continueChapter: 543 },
  { titles: ['bleach: thousand-year blood war - the separation', 'bleach: sennen kessen-hen - ketsubetsu-tan'], seasonLabel: 'TYBW Part 2', episodes: 13, endsAtChapter: 609, continueChapter: 610 },
  { titles: ['bleach: thousand-year blood war - the conflict', 'bleach: sennen kessen-hen - soukoku-tan'], seasonLabel: 'TYBW Part 3', episodes: 14, endsAtChapter: 661, continueChapter: 662 },

  // Popular Recent Multi-Season Hits
  { titles: ['oshi no ko', '【oshi no ko】', '[oshi no ko]'], seasonLabel: 'Season 1', episodes: 11, endsAtChapter: 40, continueChapter: 41 },
  { titles: ['oshi no ko season 2', '【oshi no ko】 season 2', '[oshi no ko] season 2'], seasonLabel: 'Season 2', episodes: 13, endsAtChapter: 80, continueChapter: 81 },
  { titles: ['blue lock', 'bluelock'], seasonLabel: 'Season 1', episodes: 24, endsAtChapter: 94, continueChapter: 95 },
  { titles: ['blue lock season 2', 'blue lock vs. u-20 japan', 'bluelock 2nd season'], seasonLabel: 'Season 2', episodes: 14, endsAtChapter: 149, continueChapter: 150 },
  { titles: ['kaiju no. 8', 'kaijuu 8-gou'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 38, continueChapter: 39 },
  { titles: ['delicious in dungeon', 'dungeon meshi'], seasonLabel: 'Season 1', episodes: 24, endsAtChapter: 52, continueChapter: 53 },
  { titles: ['bocchi the rock!'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 21, continueChapter: 22 },
  { titles: ['my dress-up darling', 'sono bisque doll wa koi wo suru'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 39, continueChapter: 40 },
  { titles: ['kaguya-sama: love is war', 'kaguya-sama wa kokurasetai: tensai-tachi no renai zunousen'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 46, continueChapter: 47 },
  { titles: ['kaguya-sama: love is war?', 'kaguya-sama: love is war season 2'], seasonLabel: 'Season 2', episodes: 12, endsAtChapter: 91, continueChapter: 92 },
  { titles: ['kaguya-sama: love is war -ultra romantic-', 'kaguya-sama: love is war season 3'], seasonLabel: 'Season 3', episodes: 13, endsAtChapter: 137, continueChapter: 138 },
  { titles: ['kaguya-sama: love is war -the first kiss that never ends-', 'kaguya-sama: love is war: the first kiss that never ends', 'kaguya-sama wa kokurasetai: first kiss wa owaranai'], seasonLabel: 'First Kiss Movie', isMovie: true, endsAtChapter: 160, continueChapter: 161 },
  { titles: ['haikyu!!', 'haikyuu!!'], seasonLabel: 'Season 1', episodes: 25, endsAtChapter: 71, continueChapter: 72 },
  { titles: ['haikyu!! 2nd season', 'haikyuu!! 2nd season', 'haikyu!! season 2'], seasonLabel: 'Season 2', episodes: 25, endsAtChapter: 149, continueChapter: 150 },
  { titles: ['haikyu!! 3rd season', 'haikyuu!! 3rd season', 'haikyu!! season 3'], seasonLabel: 'Season 3', episodes: 10, endsAtChapter: 190, continueChapter: 191 },
  { titles: ['haikyu!! to the top', 'haikyuu!! to the top'], seasonLabel: 'Season 4 Part 1', episodes: 13, endsAtChapter: 249, continueChapter: 250 },
  { titles: ['haikyu!! to the top part 2', 'haikyuu!! to the top 2nd-cour'], seasonLabel: 'Season 4 Part 2', episodes: 12, endsAtChapter: 292, continueChapter: 293 },
  { titles: ['haikyu!! the dumpster battle', 'haikyu!! movie: decisive battle at the garbage dump', 'gekijouban haikyuu!! gomi suteba no kessen'], seasonLabel: 'Dumpster Battle Movie', isMovie: true, endsAtChapter: 325, continueChapter: 326 },
  { titles: ['made in abyss'], seasonLabel: 'Season 1', episodes: 13, endsAtChapter: 26, continueChapter: 27 },
  { titles: ['made in abyss: dawn of the deep soul', 'made in abyss movie 3: fukaki tamashii no reimei'], seasonLabel: 'Dawn of the Deep Soul', isMovie: true, endsAtChapter: 38, continueChapter: 39 },
  { titles: ['made in abyss: the golden city of the scorching sun', 'made in abyss: retsujitsu no ougonkyou'], seasonLabel: 'Season 2', episodes: 12, endsAtChapter: 60, continueChapter: 61 },
  { titles: ['given'], seasonLabel: 'Season 1', episodes: 11, endsAtChapter: 15, continueChapter: 16 },
  { titles: ['given the movie', 'eiga given'], seasonLabel: 'Given Movie', isMovie: true, endsAtChapter: 28, continueChapter: 29 },
  { titles: ["hell's paradise", 'jigokuraku'], seasonLabel: 'Season 1', episodes: 13, endsAtChapter: 44, continueChapter: 45 },
  { titles: ['mashle: magic and muscles', 'mashle'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 38, continueChapter: 39 },
  { titles: ['mashle: magic and muscles season 2', 'mashle: magic and muscles the divine visionary candidate exam arc', 'mashle: shinkakusha kouho senbatsu shiken-hen'], seasonLabel: 'Season 2', episodes: 12, endsAtChapter: 74, continueChapter: 75 },
  { titles: ['dr. stone', 'dr stone'], seasonLabel: 'Season 1', episodes: 24, endsAtChapter: 60, continueChapter: 61 },
  { titles: ['dr. stone: stone wars', 'dr. stone season 2'], seasonLabel: 'Season 2', episodes: 11, endsAtChapter: 83, continueChapter: 84 },
  { titles: ['dr. stone: new world', 'dr. stone season 3'], seasonLabel: 'Season 3 Part 1', episodes: 11, endsAtChapter: 115, continueChapter: 116 },
  { titles: ['dr. stone: new world part 2', 'dr. stone season 3 part 2'], seasonLabel: 'Season 3 Part 2', episodes: 11, endsAtChapter: 142, continueChapter: 143 },
  { titles: ['fire force', 'enen no shouboutai'], seasonLabel: 'Season 1', episodes: 24, endsAtChapter: 90, continueChapter: 91 },
  { titles: ['fire force season 2', 'enen no shouboutai: ni no shou'], seasonLabel: 'Season 2', episodes: 24, endsAtChapter: 174, continueChapter: 175 },
  { titles: ['tokyo revengers'], seasonLabel: 'Season 1', episodes: 24, endsAtChapter: 73, continueChapter: 74 },
  { titles: ['tokyo revengers: christmas showdown', 'tokyo revengers: seiya kessen-hen'], seasonLabel: 'Season 2', episodes: 13, endsAtChapter: 125, continueChapter: 126 },
  { titles: ['tokyo revengers: tenjiku arc', 'tokyo revengers: tenjiku-hen'], seasonLabel: 'Season 3', episodes: 13, endsAtChapter: 185, continueChapter: 186 },
  { titles: ['shangri-la frontier'], seasonLabel: 'Season 1', episodes: 25, endsAtChapter: 58, continueChapter: 59 },
  { titles: ['shangri-la frontier season 2'], seasonLabel: 'Season 2', episodes: 25, endsAtChapter: 126, continueChapter: 127 },
  { titles: ['bungo stray dogs', 'bungou stray dogs'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 14, continueChapter: 15 },
  { titles: ['bungo stray dogs 2', 'bungo stray dogs season 2', 'bungou stray dogs 2nd season'], seasonLabel: 'Season 2', episodes: 12, endsAtChapter: 37, continueChapter: 38 },
  { titles: ['bungo stray dogs 3', 'bungo stray dogs season 3', 'bungou stray dogs 3rd season'], seasonLabel: 'Season 3', episodes: 12, endsAtChapter: 53, continueChapter: 54 },
  { titles: ['bungo stray dogs 4', 'bungo stray dogs season 4', 'bungou stray dogs 4th season'], seasonLabel: 'Season 4', episodes: 13, endsAtChapter: 77, continueChapter: 78 },
  { titles: ['bungo stray dogs 5', 'bungo stray dogs season 5', 'bungou stray dogs 5th season'], seasonLabel: 'Season 5', episodes: 11, endsAtChapter: 112, continueChapter: 113 },
  { titles: ['wind breaker'], seasonLabel: 'Season 1', episodes: 13, endsAtChapter: 41, continueChapter: 42 },
  { titles: ['blue box', 'ao no hako'], seasonLabel: 'Season 1', episodes: 25, endsAtChapter: 80, continueChapter: 81 },
  { titles: ['sakamoto days'], seasonLabel: 'Season 1 Part 1', episodes: 11, endsAtChapter: 37, continueChapter: 38 },
  { titles: ['sakamoto days part 2', 'sakamoto days cour 2'], seasonLabel: 'Season 1 Part 2', episodes: 11, endsAtChapter: 72, continueChapter: 73 },
  { titles: ['the promised neverland', 'yakusoku no neverland'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 37, continueChapter: 38 },
  { titles: ['record of ragnarok', 'shuumatsu no walkure'], seasonLabel: 'Season 1', episodes: 12, endsAtChapter: 19, continueChapter: 20 },
  { titles: ['record of ragnarok ii', 'record of ragnarok season 2', 'shuumatsu no walkure ii'], seasonLabel: 'Season 2', episodes: 15, endsAtChapter: 55, continueChapter: 56 },
];

function normalizeKey(value: string): string {
  return value
    .toLowerCase()
    .replace(/[×✕]/g, 'x')
    .replace(/[’'`]/g, "'")
    .replace(/[–—]/g, '-')
    .replace(/\s+/g, ' ')
    .trim();
}

const BY_ANILIST_ID = new Map<number, AnimeMangaCheckpoint>();
const BY_TITLE = new Map<string, AnimeMangaCheckpoint>();

for (const entry of ANIME_MANGA_CHECKPOINTS) {
  if (entry.aniListId) BY_ANILIST_ID.set(entry.aniListId, entry);
  for (const title of entry.titles) {
    BY_TITLE.set(normalizeKey(title), entry);
  }
}

export function findAnimeMangaCheckpoint(story: {
  id: string;
  title: string;
  mediaType: MediaType;
  totalUnits?: number | null;
}): AnimeMangaCheckpoint | null {
  if (story.mediaType !== 'anime') return null;

  const idMatch = /^anilist-anime-(\d+)$/.exec(story.id);
  if (idMatch) {
    const byId = BY_ANILIST_ID.get(Number(idMatch[1]));
    if (byId) return byId;
  }

  const byTitle = BY_TITLE.get(normalizeKey(story.title));
  if (!byTitle) return null;
  if (
    byTitle.episodes &&
    typeof story.totalUnits === 'number' &&
    story.totalUnits > 0 &&
    Math.abs(story.totalUnits - byTitle.episodes) > 2
  ) {
    return null;
  }
  return byTitle;
}
