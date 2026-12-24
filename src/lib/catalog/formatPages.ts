import type { DisplayMediaCategory } from './classification';

export const FORMAT_PAGES = {
  movie: { title: 'Movies', description: 'Explore films from across genres and decades.' },
  tv: { title: 'TV Shows', description: 'Discover television series, from ongoing favorites to complete stories.' },
  anime: { title: 'Anime', description: 'Explore Japanese animation, from seasonal series to feature films.' },
  donghua: { title: 'Donghua', description: 'Discover Chinese animated stories and series.' },
  manga: { title: 'Manga', description: 'Browse Japanese comics across genres and publication statuses.' },
  manhwa: { title: 'Manhwa', description: 'Discover Korean comics and webtoons to read next.' },
  manhua: { title: 'Manhua', description: 'Browse Chinese comics and webcomics across genres.' },
} satisfies Record<DisplayMediaCategory | 'manhua', { title: string; description: string }>;

export type FormatPage = keyof typeof FORMAT_PAGES;

export function isFormatPage(value: string): value is FormatPage {
  return Object.prototype.hasOwnProperty.call(FORMAT_PAGES, value);
}

export function formatPagePath(format: FormatPage) {
  return `/explore/${format}`;
}
