import type { StoryItem } from '@/types/story';

// Common names that providers may not index, including acronyms from translated titles.
const aliases = new Map(Object.entries({
  got: 'game of thrones', hotd: 'house of the dragon', aot: 'attack on titan',
  snk: 'shingeki no kyojin', jjk: 'jujutsu kaisen', jjba: 'jojo bizarre adventure',
  kny: 'kimetsu no yaiba', mha: 'my hero academia', bnha: 'boku no hero academia',
  opm: 'one punch man', hxh: 'hunter x hunter', fmab: 'fullmetal alchemist brotherhood',
  orv: 'omniscient reader viewpoint', sao: 'sword art online', dbz: 'dragon ball z',
  lotr: 'lord of the rings', hp: 'harry potter', twd: 'the walking dead',
  tlou: 'the last of us', bcs: 'better call saul', bb: 'breaking bad',
  atla: 'avatar the last airbender', csm: 'chainsaw man', tog: 'tower of god',
}));

const jojoParts = [
  'phantom blood', 'battle tendency', 'stardust crusaders', 'diamond is unbreakable',
  'golden wind', 'stone ocean', 'steel ball run', 'jojolion', 'the jojolands',
];

function words(text: string) {
  return text.toLowerCase().normalize('NFKD').replace(/\p{M}/gu, '')
    .replace(/['\u2019]s\b/g, '').replace(/[^\p{L}\p{N}]+/gu, ' ').trim();
}

const roman = ['i', 'ii', 'iii', 'iv', 'v', 'vi', 'vii', 'viii', 'ix', 'x'];
function parseTitle(text: string) {
  let season = 0, part = 0;
  const base = words(text)
    .replace(/\b(\d{1,2})(?:st|nd|rd|th) (season|part)\b/g, '$2 $1')
    .replace(/\b(season|s|part|pt|p|cour) *(\d{1,2}|[ivx]{1,4})\b/g, (match, label, value) => {
      const n = Number(value) || roman.indexOf(value) + 1;
      if (!n) return match;
      if (label.startsWith('s')) season = n;
      else part = n;
      return ' ';
    }).replace(/ +/g, ' ').trim();
  return { base: base || words(text), season, part };
}

function initials(title: string) {
  return title.split(' ').map(token => token[0]).join('');
}

// Bounded edit distance, including adjacent transpositions. Keep short words and numbers exact.
function closeWord(a: string, b: string) {
  if (a === b) return true;
  const limit = a.length >= 8 ? 2 : 1;
  if (a.length < 4 || a.length > 48 || Math.abs(a.length - b.length) > limit || /\d/.test(a + b)) return false;
  let previous = Array.from({ length: b.length + 1 }, (_, i) => i);
  let older = previous;
  for (let i = 1; i <= a.length; i++) {
    const row = [i];
    for (let j = 1; j <= b.length; j++) {
      row[j] = Math.min(previous[j] + 1, row[j - 1] + 1, previous[j - 1] + Number(a[i - 1] !== b[j - 1]));
      if (i > 1 && j > 1 && a[i - 1] === b[j - 2] && a[i - 2] === b[j - 1]) {
        row[j] = Math.min(row[j], older[j - 2] + 1);
      }
    }
    if (Math.min(...row) > limit) return false;
    older = previous;
    previous = row;
  }
  return previous[b.length] <= limit;
}

function names(item: StoryItem) {
  return [item.title, item.nativeTitle, ...(item.alternativeTitles ?? [])].filter((s): s is string => !!s);
}

function extractQueryYear(text: string): { cleaned: string; year: number | null } {
  const tokens = text.split(' ').filter(Boolean);
  if (tokens.length < 2) return { cleaned: text, year: null };
  let year: number | null = null;
  const kept: string[] = [];
  for (const token of tokens) {
    if (!year && /^(19\d{2}|20\d{2})$/.test(token)) {
      year = Number(token);
    } else {
      kept.push(token);
    }
  }
  return kept.length ? { cleaned: kept.join(' '), year } : { cleaned: text, year: null };
}

export function catalogSearch(query: string, known: StoryItem[]) {
  const parsedRaw = parseTitle(query);
  const { cleaned: yearStripped, year: queryYear } = extractQueryYear(parsedRaw.base);
  const parsed = { ...parsedRaw, base: yearStripped };
  const short = parsed.base.replace(/^(?:[a-z] ){1,7}[a-z]$/, s => s.replaceAll(' ', ''));
  const expanded = aliases.get(short) ?? short;
  const jojo = expanded.match(/^jojo(?: bizarre adventure)?(?: ([1-9]))?$/);
  const arc = jojo && jojoParts[(parsed.part || Number(jojo[1])) - 1];
  const target = arc || expanded;
  const terms = target.split(' ');
  const acronym = /^[a-z]{2,8}$/.test(short);
  const numbered = parsed.season || parsed.part;

  function score(item: StoryItem) {
    if (!target) return 0;
    let best = 0;
    for (const name of names(item)) {
      const title = parseTitle(name);
      const tokens = title.base.split(' ');
      let rank = 0;
      if (arc) {
        if (!title.base.includes('jojo')) continue;
        if (title.base.includes(arc)) rank = title.part ? 95 : 100;
        else if (words(name).startsWith('jojo bizarre adventure part ' + parsed.part + ' ')) rank = 90;
        best = Math.max(best, rank);
        continue;
      }
      if (title.base === target || title.base === short) rank = 100;
      else if (title.base.startsWith(target + ' ')) rank = 90;
      else if (expanded === short && acronym && initials(title.base) === short) rank = 85;
      else if (title.base.includes(target)) rank = 75;
      else if (terms.every(term => tokens.includes(term))) rank = 70;
      else if (terms.length <= 12 && terms.every(term => tokens.some(token => closeWord(term, token)))) {
        rank = tokens.length === terms.length && terms.every((term, i) => closeWord(term, tokens[i])) ? 88 : 55;
      }
      if (!rank) continue;
      if (numbered) {
        if (parsed.season && title.season && parsed.season !== title.season) continue;
        if (parsed.part && title.part && parsed.part !== title.part) continue;
        if (parsed.season && title.season === parsed.season) rank += 60;
        if (parsed.part && title.part === parsed.part) rank += 60;
        if (!title.season && !title.part && item.mediaType === 'tv') rank += 10;
        if (parsed.season && ['manga', 'manhwa', 'movie'].includes(item.mediaType)) continue;
      } else if (title.season || title.part) rank -= 5;
      best = Math.max(best, rank);
    }
    if (best > 0 && queryYear) {
      if (item.year === queryYear) best += 50;
      else if (item.year && Math.abs(item.year - queryYear) > 1) best = Math.max(1, best - 20);
    }
    if (!best && !numbered && !arc && expanded === short && (item.synopsis.toLowerCase().includes(query) ||
      item.genres.some(genre => genre.toLowerCase().includes(query)))) return 10;
    return best;
  }

  let providerQuery = target;
  if (!arc && expanded === short && target) {
    // Expand acronyms and correct spelling before asking providers that require exact input.
    const candidates = [...aliases.values(), ...known.flatMap(names).map(name => parseTitle(name).base)];
    if (!candidates.includes(target)) {
      const initialMatch = acronym && short.length <= 5 && candidates.find(name => initials(name) === short);
      const correction = candidates.find(name => {
        const tokens = name.split(' ');
        return tokens.length === terms.length && terms.every((term, i) => closeWord(term, tokens[i]));
      });
      providerQuery = correction || initialMatch || target;
    }
  }
  return { providerQuery, score };
}
