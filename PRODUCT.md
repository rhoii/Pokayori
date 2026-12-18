# Product

<!-- impeccable:product-schema 1 -->

## Platform

web

## Users

Everyday story lovers and anime, manga, manhwa, movie, and TV fans looking for one calm, personal space to discover, track, watch, and read stories—without noisy ads, popups, or mandatory account walls.

## Product Purpose

Pokayori brings Movies, TV Series, Anime, Manga, and Manhwa together under one roof so readers and viewers can discover stories by mood or format, seamlessly continue across adaptations, and track their personal library in one place. Success means returning to a story—or jumping from an anime episode to the corresponding manga chapter—feels immediate, calm, and reliable.

## Positioning

Unlike fragmented trackers, standalone readers, or ad-heavy streaming aggregators, Pokayori unifies watching and reading with bidirectional **From Screen to Page** and **From Page to Screen** continuation, local-first library persistence with zero login friction, and distraction-free native playback and portrait reading rooms.

## Operating Context

- Used on desktop and mobile web browsers for evening watching, chapter reading, and library curation.
- Built on Next.js 15 (App Router), React 19, TypeScript, and Tailwind CSS, backed by AniList GraphQL, TMDB, ARM/AniZip cross-mapping, modular video/reading provider registries, and browser `localStorage` (`pokayori_shelf_v1`, watch/reading progress, favorites, and theme preferences).
- Supports local media playback/reading (local video files, season folders, local JPEG/PNG/WebP/AVIF chapter pages) alongside online providers and optional self-hosted libraries (Komga).

## Capabilities and Constraints

- **Unified Discovery (`/`, `/explore`)**: Curated hero showcase, Top 10 charts, mood collections, quick search (`/` or `Ctrl+K`), and live AniList/TMDB filtering.
- **Story Hub (`/story/[id]`)**: Media-specific metadata, cast/staff, official reading/watching links, bidirectional Screen-to-Page / Page-to-Screen continuation, related titles, and recommendations.
- **Native Anime HLS Player**: ArtPlayer + HLS.js with Sub/Dub switching, WebVTT subtitles, skip intro/outro, and strict anime-only direct HLS (zero iframe fallbacks).
- **Movie & TV Player**: Configurable embed and optional HLS adapters with progress sync and TMDB episode metadata.
- **Portrait Reading Room**: Single-page (LTR/RTL), double-page spread, and vertical manhwa scroll modes with sliding-window preloading, searchable chapter modal, and reading preferences.
- **My Shelf (`/shelf`)**: Local-first physical bookshelf and collection management (statuses, episode/chapter progress, ratings, favorites, archive, Undo, JSON export/import).
- **Durable Constraints**:
  - Local-first storage with no mandatory user accounts or login walls.
  - Official platform links displayed whenever chapters or streams are unavailable.
  - Strict anime-only direct HLS pipeline (no iframe or embed fallback for anime).
  - Bounded provider timeouts, health-based isolation, and SSRF-hardened proxying.

## Brand Commitments

- **Name & Tagline**: *Pokayori — A little warmth through stories.*
- **Voice**: Warm, restrained, editorial, and unhurried—never loud, promotional, or cluttered.
- **Server Naming**: Preserve Pokayori's existing Gintama-inspired server naming convention (Yorozuya, Shinpachi, Sadaharu, Tsukuyo, Tama, Otose, Kagura).
- **Theme Support**: Preserve the three established themes (**Midnight Lamp**, **Warm Sepia**, **Sunlit Paper**) without altering product truth.

## Evidence on Hand

- Production codebase in `src/` (`src/app/`, `src/components/`, `src/lib/`) with Vitest unit tests.
- Real catalog/metadata integrations (AniList, TMDB, ARM, AniZip) and verified screenshots in `docs/screenshots/`.
- Do not fabricate testimonials, user counts, or unavailable streaming/chapter claims.

## Product Principles

1. **Stories first, chrome second**: Discovery, watching, reading, and shelf curation stay calm and unobstructed.
2. **One roof across mediums**: Watching an adaptation and reading its source belong to the same continuous journey.
3. **Local-first ownership**: User progress, ratings, favorites, and shelf backups belong to the user in-browser with portable JSON export/import.
4. **Honest availability**: Never invent streams or chapters; surface official platforms and local-file options when a source is unavailable.
5. **Bounded reliability**: Provider failures degrade gracefully within strict timeouts without breaking working sources.

## Accessibility & Inclusion

- Keyboard-accessible navigation, modals, dropdowns, and quick search (`/` or `Ctrl+K`, `Escape` to dismiss).
- Respects `prefers-reduced-motion` globally and preserves readable contrast across Midnight Lamp, Warm Sepia, and Sunlit Paper themes.
