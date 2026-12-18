# Pokayori

> *A little warmth through stories.*

Pokayori is a warm, editorial Next.js application for discovering, tracking, watching, and reading **Movies, TV Series, Anime, Manga, and Manhwa** under one roof.

![Pokayori Home](docs/screenshots/home.png)

---

## Visual Tour

### Unified Explore
Search and filter across AniList and TMDB by format, mood, status, and popularity.

![Pokayori Explore](docs/screenshots/explore.png)

### Story Details & Cross-Media Continuation
Atmospheric hero, media-specific metadata, official links, **From Screen to Page** / **From Page to Screen**, and draggable **Seasons & related titles**.

![Story Details](docs/screenshots/story-details.png)

![Cross-Media Continuation and Related Titles](docs/screenshots/cross-media.png)

### Portrait Manga & Manhwa Reading Room
Centered portrait volume layout with searchable chapter modal, reading preferences, and sliding-window preloading.

![Portrait Reader](docs/screenshots/reader.png)

---

## Features

### Editorial Discovery & Explore
- **Curated Home & Charts**: Editorial hero showcase, **Top 10** charts (`Today` / `Week` / `Month`), mood collections (*Rainy Comfort*, *2 AM Thrillers*, *Slice-of-Life*, *Slow-Burn*, *Bittersweet*, *Adventure*), and smooth drag-to-scroll carousels (`useDragScroll`).
- **Unified Explore (`/explore`)**: Live search and filtering across **AniList** (Anime, Manga, Manhwa) and **TMDB** (Movies, TV Series) with format, mood, release status, and sort controls.
- **Quick Search (`/` or `Ctrl+K` / `Cmd+K`)**: Instant command-style search modal accessible from anywhere.

### Story Details & Cross-Media Continuation
- **Atmospheric Hero**: Theme-aware backdrop fades, portrait cover, synopsis with *Read more*, and context-aware primary actions (*Start reading*, *Continue chapter N*, *Start watching*, *Continue episode N*, *Resume movie*).
- **Media-Specific Metadata & Official Links**: Structured description-list metadata tailored to Anime, Movies, TV Shows, Manga, and Manhwa, plus integrated official platform links (*Read officially* / *Watch officially*) and cast portrait strips.
- **Cross-Media Continuation**: Bidirectional **From Screen to Page** and **From Page to Screen** cards powered by verified `CURATED_BRIDGES`, franchise siblings, and AniList `ADAPTATION`/`SOURCE` relationships.
- **Seasons & Recommendations**: Draggable **Seasons & related titles** carousel with relationship filter, plus **More like [Title]** ranked by format, provider recommendations, genres, tags, moods, and creator.

### Screening Room Video Player (Anime, Movies & TV)
- **Native Anime HLS Player**: Powered by **ArtPlayer** and **HLS.js** with Sub/Dub switching, adaptive quality selection, customizable WebVTT subtitles, **Skip Intro / Outro** controls, Theater/Cinema modes, and local file playback.
- **Movie & TV Player**: **Sadaharu (BingeBang)** themed to match Pokayori's Midnight Lamp, Warm Sepia, and Sunlit Paper accents via BingeAPI's official URL parameters, with `postMessage` progress synchronization and **TMDB** episode thumbnails/titles.

### Portrait Manga & Manhwa Reading Room
- **Reading Modes**: Centered portrait **Single page** (LTR/RTL), **Double page** spread, and continuous **Vertical scroll** for Manhwa/Webtoons.
- **Centered Modals**: Accessible **Chapters** modal (search, `Newest`/`Oldest` sort, `Current` jump, independent pagination without interrupting the active chapter) and **Reading preferences** modal (layout, width slider, reading direction, surface swatches, image quality, auto-scroll, auto-hide controls, local files).
- **Performance & Recovery**: Sliding-window preloading and `image.decode()`, bounded LRU image cache (`ReaderImageCache`), adaptive concurrency based on `navigator.connection`, 85% next-chapter manifest prefetching, 12-second per-image timeout, and bounded single-page retry/refresh.

### Personal Shelf, Settings & Themes
- **My Shelf (`/shelf`)**: Persistent reading/watching library (`localStorage` key `pokayori_shelf_v1`) with statuses, episode/chapter progress counters, ratings, notes, custom lists, undo, and JSON export/import.
- **Three Warm Themes**: **Midnight Lamp** (deep espresso dark), **Warm Sepia** (amber reading dark), and **Sunlit Paper** (warm ivory light), switchable from the bottom dock or Settings modal.

---

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript 5.8, Tailwind CSS 3.4
- **Video & Parsing**: ArtPlayer 5, HLS.js, Cheerio, `aniwatch`
- **Metadata & Persistence**: AniList GraphQL API, TMDB API, ARM (`arm.haglund.dev`), AniZip (`api.ani.zip`), SQLite (`node:sqlite`), `localStorage`
- **Testing & Tooling**: Vitest 3, Testing Library, ESLint 9, `tsx`

---

## Streaming & Reading Providers

### Anime (Direct HLS-only, zero iframes)
- **Yorozuya (`anime-hls`, priority `5`)**: Primary native HLS provider (AniKoto) with Sub/Dub, WebVTT subtitles, and skip-intro/outro timestamps.
- **Shinpachi (`miruro-hls`, priority `15`)**: Secondary native HLS provider via Miruro API v2.0 (`MIRURO_API_URL`, defaults to `https://api.hiyori.tv`) with independent upstreams and strict Sub/Dub matching.
- **Metadata Cross-Mapping**: Public **ARM** and **AniZip** cross-mapping for AniList/MAL/TMDB IDs, split-cour detection, and prequel episode offsets.
- **Reliability**: Bounded failover (**10s** per-provider timeout, **30s** overall startup deadline), rolling EWMA latency tracking, provider cooldowns, and SSRF-hardened `/api/hls` proxying.

### Movies & TV Series
- **Sadaharu (`bingebang`, priority `5`)**: Default Movie/TV player via `bingeapi.st`, customized with Pokayori's theme colors and isolated from CinePro failures.
- **Pokayori HLS (`cinepro`, priority `20`)**: Optional self-hosted OMSS HLS backend via `CINEPRO_API_URL`.

### Manga & Manhwa
- **Kagura (`mangakatana`)**: Default public English manga and manhwa chapter provider.
- **Tsukuyo (`mangadex`)**: Secondary provider using the official MangaDex v5 API and At-Home CDN delivery reporting.
- **Otose (`komga`)**: Optional self-hosted Komga server integration.
- **Local / Direct**: Open local image files (`JPEG`, `PNG`, `WebP`, `AVIF`) or direct `https://` image URLs directly in the reader.

---

## Project Structure

```text
src/
├── app/
│   ├── api/                 # Chapters, HLS proxy, streaming, TMDB, local media routes
│   ├── explore/             # Unified search & filter page
│   ├── shelf/               # Personal library page
│   └── story/[id]/          # Story Details + Watch / Reader hub
├── components/
│   ├── catalog/             # Discovery rails, Top 10, StoryCard, ExploreClient
│   ├── layout/              # AppShell, ThemeProvider, QuickSearchModal, SettingsModal
│   ├── player/              # StoryPlayer, ArtPlayer wrapper, ServerSelector
│   ├── reader/              # ChapterReader, OnlineChapters, ReaderModal, ReaderSettingsDrawer
│   └── story/               # StoryHubClient, CrossMediaContinuation, StoryRecommendations
├── data/                    # Curated catalog & verified cross-media bridges
└── lib/
    ├── api/                 # AniList, TMDB, ARM, AniZip clients
    ├── catalog/             # Catalog lookup, cover enricher, recommendation ranker
    ├── hooks/               # useDragScroll, useScrollEdges
    ├── manga/               # Reader provider registry, matcher, imageCache, imageQueue
    ├── media/               # Embed/player URL builders, playerPrefs, watch progress
    ├── store/               # shelfStore, personalization
    └── streaming/           # Provider manager, health monitor, anime/movie/TV adapters
```

---

## Getting Started

### Prerequisites
- **Node.js `>=22.5.0`** (required for built-in `node:sqlite`)

### Setup
1. Install dependencies:
   ```bash
   npm install
   ```
2. Copy `.env.example` to `.env.local` and configure any optional keys:
   ```env
   # Required for live Movies & TV Series metadata from TMDB
   TMDB_API_KEY=your_tmdb_api_key_here
   ```
   See [.env.example](.env.example) for all server-side provider toggles (`BINGEBANG_ENABLED`, `ANIME_HLS_ENABLED`, `MIRURO_HLS_ENABLED`, `CINEPRO_ENABLED`), timeout tuning, and proxy allowlists. Never commit `.env.local`.
3. Start the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000).

---

## Keyboard Shortcuts

- `/` or `Ctrl+K` / `Cmd+K` — Open Quick Search
- `ArrowLeft` / `ArrowRight` — Previous / next page in Single & Double page reader modes (respects LTR/RTL)
- `Escape` — Close active modal or exit Immersive reading mode

---

## Scripts

- `npm run dev` — Start Next.js development server
- `npm run build` — Build for production
- `npm run start` — Start production server
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest test suite (`vitest run`)
- `npm run test:watch` — Run Vitest in watch mode

---

## License & DMCA

- **License**: Licensed under the [MIT License](LICENSE).
- **Copyright / DMCA**: Pokayori does not host or distribute media files. See [DMCA.md](DMCA.md) for our content disclaimer and takedown notice procedure.
