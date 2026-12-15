'use client';

import React, { useEffect, useState } from 'react';

import { ChapterReader } from '@/components/reader/ChapterReader';
import Link from 'next/link';
import {
  ArrowLeft,
  ArrowRight,
  Bookmark,
  BookOpen,
  Check,
  ExternalLink as ExternalLinkIcon,
  Minus,
  Plus,
  Sparkles,
  Star,
} from 'lucide-react';
import dynamic from 'next/dynamic';
import { Card } from '@/components/ui/Card';
import { Button } from '@/components/ui/Button';
import { Badge } from '@/components/ui/Badge';
import { MediaTypeBadge } from '@/components/ui/MediaTypeBadge';
import { SafeCoverImage } from '@/components/ui/SafeCoverImage';
import { StoryCard } from '@/components/catalog/StoryCard';
import { MOOD_META, type ShelfStatus, type StoryDetailPayload } from '@/types/story';
import { formatUnitText, sanitizeExternalUrl } from '@/lib/utils/sanitize';
import { useShelf } from '@/lib/store/shelfStore';

const StoryPlayer = dynamic(() => import('../player/StoryPlayer').then(m => m.StoryPlayer), {
  ssr: false,
  loading: () => (
    <div
      role="status"
      aria-label="Loading player"
      className="animate-pk-fade flex aspect-video flex-col items-center justify-center gap-3 rounded-2xl border border-border bg-surface p-6 text-center"
    >
      <div className="h-8 w-8 animate-spin rounded-full border-2 border-border border-t-accent" />
      <span className="font-display text-xs tracking-wide text-muted">Loading player…</span>
    </div>
  ),
});

const STATUS_LABELS: Record<ShelfStatus, string> = {
  in_progress: 'In Progress',
  plan_to: 'Plan to Watch/Read',
  completed: 'Completed',
  paused: 'Paused',
  dropped: 'Dropped',
};

export function StoryHubClient({
  detail,
  trailerId = null,
  onlineEnabled = false,
}: {
  detail: StoryDetailPayload;
  trailerId?: string | null;
  onlineEnabled?: boolean;
}) {
  const { story, siblings, bridges, recommendations } = detail;
  const {
    getEntry,
    upsertFromStory,
    updateStatus,
    incrementProgress,
    decrementProgress,
    mounted,
  } = useShelf();

  const [expandedSynopsis, setExpandedSynopsis] = useState(false);
  const [readerOpen, setReaderOpen] = useState(story.mediaType==='manga'||story.mediaType==='manhwa');
  const [switchingTo, setSwitchingTo] = useState<string | null>(null);
  const [showExtras, setShowExtras] = useState(false);
  useEffect(() => {
    setSwitchingTo(null);
    setShowExtras(false);
  }, [story.id]);
  const entry = mounted ? getEntry(story.id) : undefined;
  const isWatchable =
    story.mediaType === 'movie' || story.mediaType === 'tv' || story.mediaType === 'anime';

  const safeLinks = story.externalLinks
    .map((link) => {
      const safeUrl = sanitizeExternalUrl(link.url);
      return safeUrl ? { ...link, url: safeUrl } : null;
    })
    .filter((l): l is NonNullable<typeof l> => l !== null);

  const isLongSynopsis = story.synopsis.length > 260;

  return (
    <div className="space-y-8">
      <Link
        href="/explore"
        className="inline-flex items-center gap-1.5 text-xs font-medium text-muted transition-colors hover:text-accent"
      >
        <ArrowLeft className="h-3.5 w-3.5" aria-hidden="true" />
        Back to Explore
      </Link>

      {detail.relations && detail.relations.length > 0 && (() => {
        const before = detail.relations.filter((r) => r.relationType === 'PREQUEL' || r.relationType === 'PARENT');
        const sequels = detail.relations.filter((r) => r.relationType === 'SEQUEL');
        const extras = detail.relations.filter(
          (r) => r.relationType !== 'PREQUEL' && r.relationType !== 'PARENT' && r.relationType !== 'SEQUEL'
        );
        const renderLink = (rel: NonNullable<typeof detail.relations>[number]) => (
          <Link
            key={rel.id}
            href={`/story/${rel.id}`}
            onClick={() => setSwitchingTo(rel.title)}
            className={`inline-flex items-center gap-2 rounded-xl border px-3 py-1.5 text-xs transition-all duration-150 active:scale-95 ${
              switchingTo === rel.title
                ? 'border-accent bg-accent/20 text-ink'
                : 'border-border bg-surface hover:border-accent/60 hover:bg-elevated'
            }`}
          >
            <span className="font-semibold text-accent">{rel.relationLabel}</span>
            <span className="max-w-[14rem] truncate font-medium text-ink">{rel.title}</span>
            {(rel.year || rel.totalUnits) && (
              <span className="text-muted">
                ({[rel.year, rel.totalUnits ? `${rel.totalUnits} ${rel.unitLabel}` : null].filter(Boolean).join(' · ')})
              </span>
            )}
          </Link>
        );
        return (
          <section aria-label="Seasons and related entries" className="space-y-2">
            <div className="flex flex-wrap items-center gap-2">
              <span className="mr-1 text-xs font-semibold uppercase tracking-wider text-muted">
                Seasons &amp; Related
              </span>
              {before.map(renderLink)}
              <span
                aria-current="page"
                className="inline-flex items-center gap-2 rounded-xl border border-accent bg-accent px-3 py-1.5 text-xs font-semibold text-[#110f0d] shadow-sm"
              >
                <span>Current</span>
                <span className="max-w-[14rem] truncate">{story.title}</span>
                {(story.year || story.totalUnits) && (
                  <span className="opacity-75">
                    ({[story.year, story.totalUnits ? `${story.totalUnits} ${story.unitLabel}` : null].filter(Boolean).join(' · ')})
                  </span>
                )}
              </span>
              {sequels.map(renderLink)}
              {extras.length > 0 && (
                <button
                  type="button"
                  aria-expanded={showExtras}
                  onClick={() => setShowExtras((v) => !v)}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-muted transition-colors hover:border-accent/60 hover:text-ink"
                >
                  {showExtras ? `Hide ${extras.length} Side Stories` : `+ ${extras.length} Side Stories / Specials`}
                </button>
              )}
              {switchingTo && (
                <span role="status" className="ml-1 animate-pulse text-xs font-medium text-accent">
                  Switching to {switchingTo}...
                </span>
              )}
            </div>
            {showExtras && extras.length > 0 && (
              <div className="animate-pk-fade flex max-h-48 flex-wrap gap-2 overflow-y-auto rounded-2xl border border-border bg-surface p-3">
                {extras.map(renderLink)}
              </div>
            )}
          </section>
        );
      })()}

      <div className={`transition-opacity duration-300 ${switchingTo ? 'pointer-events-none opacity-45' : 'opacity-100'}`}>
      {isWatchable && (
        <section aria-label="Cozy Theater Player">
          <StoryPlayer key={story.id} story={story} trailer={trailerId} onlineEnabled={onlineEnabled} />
        </section>
      )}
      {!isWatchable && readerOpen && <ChapterReader onlineOnly title={story.title} key={story.id} storyId={story.id} />}
      </div>
      {/* Atmospheric Story Header */}
      <section className="relative overflow-hidden rounded-3xl border border-border bg-surface shadow-cozy">
        {story.bannerImage ? (
          <div className="absolute inset-0 opacity-20">
            {/* eslint-disable-next-line @next/next/no-img-element */}
            <img
              src={story.bannerImage}
              alt=""
              aria-hidden="true"
              className="h-full w-full object-cover blur-sm"
            />
            <div className="absolute inset-0 bg-gradient-to-t from-surface via-surface/85 to-surface/60" />
          </div>
        ) : (
          <div
            aria-hidden="true"
            className="absolute inset-0 bg-gradient-to-br from-accent/10 via-transparent to-sage/10"
          />
        )}

        <div className="relative flex flex-col gap-6 p-6 sm:p-8 md:flex-row">
          <div className="mx-auto w-44 shrink-0 overflow-hidden rounded-2xl border border-border shadow-cozy sm:w-52 md:mx-0">
            <div className="aspect-[2/3] w-full">
              <SafeCoverImage
                src={story.coverImage}
                alt={story.title}
                mediaType={story.mediaType}
                className="h-full w-full"
              />
            </div>
          </div>

          <div className="flex flex-1 flex-col justify-between space-y-5">
            <div className="space-y-3">
              <div className="flex flex-wrap items-center gap-2">
                <MediaTypeBadge mediaType={story.mediaType} />
                {story.year && <Badge>{story.year}</Badge>}
                <Badge>{formatUnitText(story.totalUnits, story.unitLabel)}</Badge>
                <Badge variant="sage" className="capitalize">
                  {story.status}
                </Badge>
                {story.rating !== null && (
                  <Badge variant="accent">
                    <Star className="h-3 w-3 fill-accent text-accent" aria-hidden="true" />
                    {story.rating.toFixed(1)} / 10
                  </Badge>
                )}
              </div>

              <div>
                <h1 className="font-display text-3xl font-semibold tracking-tight text-ink sm:text-4xl">
                  {story.title}
                </h1>
                {story.nativeTitle && (
                  <p className="mt-1 text-sm text-muted">{story.nativeTitle}</p>
                )}
              </div>

              {/* Mood & Genre tags */}
              <div className="flex flex-wrap gap-1.5">
                {story.moods.map((mood) => (
                  <Link key={mood} href={`/explore?mood=${mood}`}>
                    <Badge variant="accent" className="transition-opacity hover:opacity-85">
                      {MOOD_META[mood].shortLabel}
                    </Badge>
                  </Link>
                ))}
                {story.genres.map((genre) => (
                  <Badge key={genre}>{genre}</Badge>
                ))}
              </div>

              {/* Rich Credits & Metadata (Movies/TV & Manga/Manhwa) */}
              {(story.director ||
                (story.cast && story.cast.length > 0) ||
                story.author ||
                story.artist ||
                story.latestChapter ||
                story.originalLanguage) && (
                <dl className="grid grid-cols-1 gap-x-6 gap-y-2 border-t border-border/50 pt-3 text-xs sm:grid-cols-2">
                  {story.director && (
                    <div>
                      <dt className="text-muted">Director / Creator</dt>
                      <dd className="font-medium text-ink">{story.director}</dd>
                    </div>
                  )}
                  {story.cast && story.cast.length > 0 && (
                    <div>
                      <dt className="text-muted">Cast</dt>
                      <dd className="line-clamp-1 font-medium text-ink">
                        {story.cast.slice(0, 5).join(', ')}
                      </dd>
                    </div>
                  )}
                  {story.author && (
                    <div>
                      <dt className="text-muted">Author</dt>
                      <dd className="font-medium text-ink">{story.author}</dd>
                    </div>
                  )}
                  {story.artist && story.artist !== story.author && (
                    <div>
                      <dt className="text-muted">Artist</dt>
                      <dd className="font-medium text-ink">{story.artist}</dd>
                    </div>
                  )}
                  {story.latestChapter && (
                    <div>
                      <dt className="text-muted">Latest Chapter</dt>
                      <dd className="font-medium text-accent">{story.latestChapter}</dd>
                    </div>
                  )}
                  {story.originalLanguage && (
                    <div>
                      <dt className="text-muted">Original Language</dt>
                      <dd className="font-medium uppercase text-ink">
                        {story.originalLanguage}
                      </dd>
                    </div>
                  )}
                </dl>
              )}

              {/* Synopsis */}
              <div className="max-w-3xl">
                <p
                  className={`whitespace-pre-line text-sm leading-relaxed text-ink/90 ${
                    !expandedSynopsis && isLongSynopsis ? 'line-clamp-4' : ''
                  }`}
                >
                  {story.synopsis}
                </p>
                {isLongSynopsis && (
                  <button
                    type="button"
                    onClick={() => setExpandedSynopsis((prev) => !prev)}
                    className="mt-1 text-xs font-medium text-accent hover:underline"
                  >
                    {expandedSynopsis ? 'Show less' : 'Read full synopsis'}
                  </button>
                )}
              </div>
            </div>

            {/* Inline Shelf Tracker Bar */}
            <div className="flex flex-wrap items-center gap-3 rounded-2xl border border-border bg-bg/80 p-3.5 backdrop-blur-sm">
              {!isWatchable && (<Button onClick={() => setReaderOpen(prev => !prev)}><BookOpen size={16} />{readerOpen ? "Close Reader" : "Open Reader"}</Button>)}
              {!entry ? (
                <>
                  <Button onClick={() => upsertFromStory(story, 'in_progress')}>
                    <Bookmark className="h-4 w-4" aria-hidden="true" />
                    Add to My Shelf
                  </Button>
                  <Button
                    variant="secondary"
                    onClick={() => upsertFromStory(story, 'plan_to')}
                  >
                    Plan to Watch / Read
                  </Button>
                </>
              ) : (
                <>
                  <span className="inline-flex items-center gap-1.5 text-xs font-semibold text-sage">
                    <Check className="h-4 w-4" aria-hidden="true" />
                    On Your Shelf
                  </span>

                  <select
                    aria-label="Shelf status"
                    value={entry.status}
                    onChange={(e) => updateStatus(story.id, e.target.value as ShelfStatus)}
                    className="rounded-xl border border-border bg-surface px-3 py-1.5 text-xs font-medium text-ink focus:border-accent focus:outline-none"
                  >
                    {(Object.keys(STATUS_LABELS) as ShelfStatus[]).map((st) => (
                      <option key={st} value={st}>
                        {STATUS_LABELS[st]}
                      </option>
                    ))}
                  </select>

                  <div className="inline-flex items-center gap-1.5 rounded-xl border border-border bg-surface px-2 py-1">
                    <button
                      type="button"
                      onClick={() => decrementProgress(story.id)}
                      aria-label="Decrease progress"
                      className="rounded-lg p-1 text-muted transition-all duration-150 hover:bg-elevated hover:text-ink active:scale-90"
                    >
                      <Minus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                    <span className="min-w-[4.5rem] text-center text-xs font-semibold tabular-nums text-ink">
                      {entry.progress}
                      {entry.totalUnits ? ` / ${entry.totalUnits}` : ''} {entry.unitLabel}
                    </span>
                    <button
                      type="button"
                      onClick={() => incrementProgress(story.id)}
                      aria-label="Increase progress"
                      className="rounded-lg p-1 text-accent transition-all duration-150 hover:bg-elevated active:scale-90"
                    >
                      <Plus className="h-3.5 w-3.5" aria-hidden="true" />
                    </button>
                  </div>

                  <Link
                    href="/shelf"
                    className="ml-auto text-xs font-medium text-accent hover:underline"
                  >
                    Manage on Shelf →
                  </Link>
                </>
              )}
            </div>
          </div>
        </div>
      </section>

      {/* Inline Cozy Theater Player */}



      {/* Continue the Story Bridge */}
      {bridges.length > 0 && (
        <section aria-labelledby="bridge-heading" className="space-y-3">
          {bridges.map((bridge) => (
            <Card
              key={bridge.id}
              className="border-accent/40 bg-gradient-to-r from-accent/10 via-surface to-surface p-5 sm:p-6"
            >
              <div className="flex flex-col justify-between gap-4 md:flex-row md:items-center">
                <div className="space-y-1.5">
                  <div className="inline-flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wider text-accent">
                    <Sparkles className="h-3.5 w-3.5" aria-hidden="true" />
                    Continue the Story Bridge
                  </div>
                  <h2 id="bridge-heading" className="font-display text-lg font-semibold text-ink">
                    {bridge.fromCheckpoint} → {bridge.toCheckpoint}
                  </h2>
                  <p className="max-w-2xl text-sm text-muted">{bridge.note}</p>
                </div>
                <Link href={`/story/${bridge.targetStory.id}`} className="shrink-0">
                  <Button>
                    <BookOpen className="h-4 w-4" aria-hidden="true" />
                    Jump to {bridge.targetStory.mediaType.charAt(0).toUpperCase() + bridge.targetStory.mediaType.slice(1)}
                    <ArrowRight className="h-4 w-4" aria-hidden="true" />
                  </Button>
                </Link>
              </div>
            </Card>
          ))}
        </section>
      )}

      {/* Connected Formats ("In This Story World") */}
      {siblings.length > 0 && (
        <section aria-labelledby="siblings-heading" className="space-y-3">
          <h2 id="siblings-heading" className="font-display text-xl font-semibold text-ink">
            In This Story World
          </h2>
          <div className="grid grid-cols-1 gap-4 sm:grid-cols-2 lg:grid-cols-3">
            {siblings.map((sibling) => (
              <Link key={sibling.id} href={`/story/${sibling.id}`} className="group block">
                <Card hover className="flex items-center gap-4 p-3.5">
                  <div className="h-20 w-14 shrink-0 overflow-hidden rounded-lg border border-border">
                    <SafeCoverImage
                      src={sibling.coverImage}
                      alt={sibling.title}
                      mediaType={sibling.mediaType}
                      className="h-full w-full"
                    />
                  </div>
                  <div className="min-w-0 flex-1 space-y-1">
                    <MediaTypeBadge mediaType={sibling.mediaType} />
                    <h3 className="truncate font-display text-sm font-semibold text-ink transition-colors group-hover:text-accent">
                      {sibling.title}
                    </h3>
                    <p className="text-xs text-muted">
                      {sibling.year ?? 'Classic'} ·{' '}
                      {formatUnitText(sibling.totalUnits, sibling.unitLabel)}
                    </p>
                  </div>
                  <ArrowRight className="h-4 w-4 shrink-0 text-muted transition-transform duration-150 group-hover:translate-x-0.5 group-hover:text-accent" aria-hidden="true" />
                </Card>
              </Link>
            ))}
          </div>
        </section>
      )}

      {/* Legal Where to Watch / Read */}
      {safeLinks.length > 0 && (
        <section aria-labelledby="links-heading" className="space-y-3">
          <h2 id="links-heading" className="font-display text-xl font-semibold text-ink">
            Where to Watch &amp; Read Legally
          </h2>
          <div className="flex flex-wrap gap-2.5">
            {safeLinks.map((link) => (
              <a
                key={`${link.label}-${link.url}`}
                href={link.url}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-2 rounded-xl border border-border bg-surface px-4 py-2.5 text-sm font-medium text-ink transition-colors hover:border-accent/60 hover:bg-elevated hover:text-accent"
              >
                {link.label}
                <ExternalLinkIcon className="h-3.5 w-3.5 text-muted" aria-hidden="true" />
              </a>
            ))}
          </div>
        </section>
      )}

      {/* Cross-Media Same Vibe Recommendations */}
      {recommendations.length > 0 && (
        <section aria-labelledby="vibe-heading" className="space-y-4">
          <div>
            <h2 id="vibe-heading" className="font-display text-xl font-semibold text-ink">
              Same Cozy Vibe Across Mediums
            </h2>
            <p className="mt-1 text-xs text-muted">
              Movies, anime, manga, and manhwa that share this story&apos;s atmosphere.
            </p>
          </div>
          <div className="grid grid-cols-2 gap-4 sm:grid-cols-3 lg:grid-cols-6">
            {recommendations.map((rec) => (
              <StoryCard key={rec.id} story={rec} />
            ))}
          </div>
        </section>
      )}
    </div>
  );
}




