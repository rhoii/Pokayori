# Phase 02 — Unified Data Layer & API Connectors

## Objective
Build Pokayori's unified cross-media domain model, curated fallback catalog, and live API connectors (AniList GraphQL + optional TMDB) with caching, normalization, and rock-solid offline/error resilience.

## Requirements
1. **Unified Domain Models (`src/types/story.ts`)**
   - `MediaType`: `'movie' | 'anime' | 'manga' | 'manhwa'`
   - `MoodTag`: `'rainy-comfort' | 'late-night-thriller' | 'warm-slice-of-life' | 'slow-burn-cinema' | 'bittersweet-beauty' | 'grand-adventure'`
   - `StoryItem`: normalized shape across all 4 mediums (`id`, `slug`, `title`, `nativeTitle`, `mediaType`, `year`, `status`, `rating`, `coverImage`, `bannerImage`, `synopsis`, `genres`, `moods`, `totalUnits`, `unitLabel` (`'min' | 'eps' | 'ch'`), `franchiseId`, `externalLinks`, `source`: `'curated' | 'anilist' | 'tmdb'`)
   - `StoryBridge`: cross-media handoff metadata (`fromStoryId`, `toStoryId`, `fromCheckpoint`, `toCheckpoint`, `note`, e.g., *"Finished Anime Season 1 (Ep 12)? Pick up at Manhwa Ch. 45"*).
   - `ShelfEntry` & `CustomList` types for Phase 5 readiness.

2. **Rich Curated Catalog (`src/data/curatedCatalog.ts`)**
   - Author at least **24 high-quality entries** spanning **Movies, Anime, Manga, and Manhwa** (at least 6 per medium) organized into connected franchises where applicable (e.g., *Solo Leveling* Anime + Manhwa; *Frieren* Anime + Manga; *Oldboy* Movie + Manga; *Spirited Away* Movie; *Chainsaw Man* Anime + Manga; *Omniscient Reader* Manhwa; *Look Back* Anime Movie + Manga; *Parasite* Movie; *Yotsuba&!* Manga; *A Silent Voice* Movie + Manga; *Tower of God* Anime + Manhwa; *Past Lives* Movie, etc.).
   - Include realistic **StoryBridge** handoff entries linking adaptations, accurate **MoodTag** assignments, and **legal external watch/read links** (Crunchyroll, Netflix, Webtoon, MANGA Plus, Letterboxd, AniList, etc.).

3. **Live API Connectors + Server Route Handlers**
   - **AniList Connector (`src/lib/api/anilist.ts`):** Query public AniList GraphQL API for Anime, Manga (`countryOfOrigin: JP`), and Manhwa (`countryOfOrigin: KR`). Strip HTML tags safely from AniList descriptions and normalize into `StoryItem`.
   - **TMDB Connector (`src/lib/api/tmdb.ts`):** Server-side fetch using `process.env.TMDB_API_KEY`. If `TMDB_API_KEY` is missing, gracefully skip network call and seamlessly serve curated movies without throwing errors.
   - **Unified Catalog Service (`src/lib/catalog.ts`):** Merges curated data + live API results, deduplicates by normalized title + medium, applies in-memory TTL caching (e.g., 5 minutes), enforces request timeouts (e.g., 5s), and falls back cleanly to curated data on network failure or HTTP 429 rate limits.
   - Expose Next.js Route Handlers under `/api/catalog` (search & filter) and `/api/story/[id]` (detail + related adaptations + bridges).

## Automated Tests Required
- Normalization tests for AniList & TMDB payloads (including null/missing cover, null synopsis, HTML-escaped descriptions, unknown episode/chapter counts).
- Fallback & timeout tests verifying `/api/catalog` returns curated results cleanly when `fetch` rejects or `TMDB_API_KEY` is unset.
- Cross-media bridge lookup tests verifying bidirectional/related story matching by `franchiseId`.

## Phase-Specific Audit Focus
- Verify **no API key is ever leaked** to client bundles (`TMDB_API_KEY` stays strictly server-side).
- Verify HTML sanitization on AniList synopses (no raw `<br>`, `<i>`, or XSS vectors).
- Verify zero crashes when requesting unknown story IDs (`/api/story/does-not-exist` returns clean 404 JSON).
- Run `AUDIT_CHECKLIST.md` completely and save `audits/phase-02-audit.md`.
