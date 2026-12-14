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

## Scripts

- `npm run dev` — Start development server
- `npm run build` — Build for production
- `npm run start` — Start production server
- `npm run typecheck` — Run TypeScript type checking (`tsc --noEmit`)
- `npm run lint` — Run ESLint
- `npm test` — Run Vitest test suite
