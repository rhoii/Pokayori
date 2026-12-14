# Pokayori — App Guide

**Pokayori** (*pokapoka* + *biyori* — "a warm, cozy day made for stories") is a unified, cozy web platform for discovering, bridging, and tracking **Movies, Anime, Manga, and Manhwa** under one calm roof.

## Features
- **3 Cozy Themes:** *Midnight Lamp* (warm espresso dark), *Warm Sepia* (reading mode), and *Sunlit Paper* (daytime cream), persisted cleanly with zero flash.
- **Cozy Home & Mood-Based Discovery (`/`):** Time-of-day greeting, Continue Your Shelf strip, and mood-based cross-media browsing (*Rainy Afternoon Comfort*, *2 AM Plot Twists*, *Warm Slice-of-Life*, *Slow-Burn Cinema*, *Bittersweet Beauty*, *Grand Adventure*).
- **Unified Search & Explore (`/explore`):** Search across Movies, Anime, Manga, and Manhwa simultaneously with debounced search, URL-synced filters, AniList GraphQL + optional TMDB live data, and a 24-title curated offline fallback catalog.
- **Unified Story Hub & "Continue the Story" Bridge (`/story/[id]`):** Links adaptations across mediums (e.g., Anime → Manga/Manhwa exact chapter handoffs), legal external watch/read links, and cross-media "Same Vibe" recommendations.
- **Personal Shelf & Tracker (`/shelf`):** Track status, `+1`/`-1` episode or chapter steppers, 1–5 cozy ratings, personal notes, custom cozy lists, stats summary, and validated JSON export/import backup.

## Running Locally

```bash
npm install
npm run dev
```

Open `http://localhost:3000` in your browser.

### Optional Live Movie Search (TMDB)
AniList (Anime, Manga, Manhwa) works with **no API key**, and Pokayori includes a rich built-in curated catalog for offline/zero-key use. To enable live TMDB movie search, create `.env.local`:

```env
TMDB_API_KEY=your_tmdb_api_key_here
```

## Verification Commands
```bash
npm run typecheck
npm run lint
npm test
npm run build
```
