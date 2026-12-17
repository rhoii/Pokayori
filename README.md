# Pokayori

A personal Next.js app for discovering, tracking, watching, and reading **Movies, TV Series, Anime, Manga, and Manhwa** under one warm roof.

## Features

- **Editorial Discovery**: Home showcase, **Top 10** charts (`Today` / `Week` / `Month` across formats), drag-to-scroll shelves, and mood-based curation.
- **Unified Explore**: Live search and filtering across AniList (Anime, Manga, Manhwa) and TMDB (Movies, TV Series) with format, mood, status, and sort controls.
- **Story Hub & Seasons**: Dedicated hub for each title with prequel/sequel navigation, collapsed side-story/special drawers, cross-media bridges (anime ↔ manga/manhwa), and personal shelf tracking.
- **Custom Player & Reader**: HLS/video playback with quality, playback speed, customizable subtitles, **Skip Opening / Skip Outro** controls and timeline highlights, local media playback, and a chapter reader.
- **Themes**: Switchable Dark, Sepia, and Light themes.

## Tech Stack

- **Framework**: Next.js 15 (App Router), React 19, TypeScript, Tailwind CSS
- **Data & Persistence**: AniList GraphQL API, TMDB API, SQLite (`node:sqlite`), `localStorage` shelf state
- **Testing & Tooling**: Vitest, Testing Library, ESLint

## Getting Started

1. Install dependencies:
   ```bash
   npm install
   ```
2. *(Optional)* Create `.env.local` in the project root to enable live TMDB Movies & TV Series search:
   ```env
   TMDB_API_KEY=your_tmdb_api_key
   ```
3. Start the development server:
   ```bash
   npm run dev
   ```
   Open [http://localhost:3000](http://localhost:3000) in your browser.

## Streaming Providers & Reliability

Pokayori uses separate, independently configurable streaming registries with bounded failover (**10s** per-provider timeout, **30s** overall startup deadline), rolling EWMA latency monitoring, provider cooldowns, and hardened `/api/hls` proxying (SSRF protection, byte-range forwarding, and `text/vtt` subtitle normalization):

- **Anime (Direct HLS-only, zero iframes)**:
  - **Yorozuya (AniKoto — `anime-hls`, priority `5`)**: Primary native HLS provider with Sub/Dub audio, WebVTT subtitles, and skip-intro/outro ranges.
  - **Miruro (`miruro-hls`, priority `15`)**: Secondary native HLS provider via Miruro API v2.0 (`MIRURO_API_URL`, defaults to `https://api.hiyori.tv`), prioritizing independent non-AniKoto upstreams (`hop` / `sun`) with WebVTT subtitles and strict Sub/Dub matching.
  - **Metadata Cross-Mapping**: Public **ARM** (`arm.haglund.dev`) and **AniZip** (`api.ani.zip`) cross-mapping for AniList/MAL/TMDB IDs, split-cour detection, and prequel episode offsets.
- **Movies & TV Series**:
  - **Sadaharu (BingeBang — `bingebang`, priority `5`)**: Default Movie/TV player, isolated from CinePro failures.
  - **Pokayori HLS (CinePro Core — `cinepro`, priority `20`)**: Optional self-hosted OMSS HLS backend configured via `CINEPRO_API_URL`.

See [.env.example](.env.example) for all server-side provider toggles and timeout settings. Never commit `.env.local` or API keys.

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Build for production
- `npm run start` — Start production server
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest test suite
