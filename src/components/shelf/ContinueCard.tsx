'use client';

import React from 'react';
import Link from 'next/link';
import { ArrowRight } from 'lucide-react';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import type { ShelfEntry } from '@/types/story';
import { continueMaterial, isWatchableMedia, shelfProgress, shelfResumeUrl, SHELF_FORMATS, type ShelfFormat } from './shelfView';

export function ContinueCard({ entry, coverUrl, format }: {
  entry: ShelfEntry; coverUrl: string | null; format?: ShelfFormat;
}) {
  const progress = shelfProgress(entry, true);
  const resume = isWatchableMedia(entry.mediaType) ? 'Resume watching' : 'Resume reading';
  const category = format ?? entry.displayCategory ?? entry.mediaType;
  const label = category === 'unclassified' ? 'Unclassified animation' : SHELF_FORMATS.find(item => item.id === category)?.label;
  return <Link href={shelfResumeUrl(entry)} className="shelf-continue-item" data-material={continueMaterial(entry.storyId)}
    aria-label={resume + ' ' + entry.title + ', ' + progress.label + (progress.percent === null ? '' : ', ' + progress.percent + '%')}>
    <span className="shelf-card-fittings" aria-hidden="true" />
    <span className="shelf-continue-cover">
      <SafeCoverImage src={coverUrl} alt="" mediaType={entry.mediaType} className="h-full w-full object-contain" />
    </span>
    <span className="shelf-continue-body">
      <span className="shelf-continue-title">{entry.title}</span>
      <span className="shelf-continue-progress">{progress.label}{progress.percent !== null && ' · ' + progress.percent + '%'}</span>
      {label && <span className="shelf-continue-format">{label}</span>}
      <span className="shelf-continue-bottom">
        {progress.percent !== null && <span className="shelf-progress-track" aria-hidden="true"><span style={{ width: progress.percent + '%' }} /></span>}
        <span className="shelf-resume-action">Resume <ArrowRight size={13} aria-hidden="true" /></span>
      </span>
    </span>
  </Link>;
}
