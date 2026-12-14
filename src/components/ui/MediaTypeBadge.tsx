import React from 'react';
import { Film, Tv, Clapperboard, BookOpen, ScrollText } from 'lucide-react';
import type { MediaType } from '@/types/story';

export type { MediaType };

const MEDIA_META: Record<
  MediaType,
  { label: string; classes: string; icon: React.ReactNode }
> = {
  movie: {
    label: 'Movie',
    classes: 'bg-amber-500/15 text-amber-400 border-amber-500/30',
    icon: <Film className="h-3 w-3" aria-hidden="true" />,
  },
  tv: {
    label: 'TV Series',
    classes: 'bg-violet-500/15 text-violet-300 border-violet-500/30',
    icon: <Clapperboard className="h-3 w-3" aria-hidden="true" />,
  },
  anime: {
    label: 'Anime',
    classes: 'bg-orange-500/15 text-orange-400 border-orange-500/30',
    icon: <Tv className="h-3 w-3" aria-hidden="true" />,
  },
  manga: {
    label: 'Manga',
    classes: 'bg-emerald-500/15 text-emerald-400 border-emerald-500/30',
    icon: <BookOpen className="h-3 w-3" aria-hidden="true" />,
  },
  manhwa: {
    label: 'Manhwa',
    classes: 'bg-sky-500/15 text-sky-400 border-sky-500/30',
    icon: <ScrollText className="h-3 w-3" aria-hidden="true" />,
  },
};

export function MediaTypeBadge({
  mediaType,
  className = '',
}: {
  mediaType: MediaType;
  className?: string;
}) {
  const meta = MEDIA_META[mediaType];
  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full border px-2.5 py-0.5 text-[11px] font-semibold tracking-wide ${meta.classes} ${className}`}
    >
      {meta.icon}
      {meta.label}
    </span>
  );
}
