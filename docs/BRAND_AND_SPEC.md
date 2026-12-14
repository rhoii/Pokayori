# Pokayori — Brand Identity & Product Specification

## 1. Brand Identity
- **Name:** **Pokayori**
- **Origin:** Japanese *pokapoka* (ぽかぽか, warm & toasty) + *biyori* (日和, a gentle day made for reading or watching) — *"A warm, cozy day made for stories."*
- **Tagline:** *"Your cozy corner for every story."*
- **Media Covered:** Movies, Anime, Manga, and Manhwa — unified under one calm, cohesive roof.

---

## 2. Cozy Visual Design System

All UI must feel warm, tactile, calm, and eye-friendly (never sterile white or harsh `#000000` black).

### Theme 1: Midnight Lamp *(Default)*
- Background: `#181512` (warm espresso charcoal)
- Surface / Card: `#241F1B`
- Elevated Surface / Hover: `#2E2722`
- Border: `#382F29`
- Primary Text: `#F6EFE6` (warm cream)
- Muted Text: `#B8AA9B`
- Primary Accent: `#E89B54` (amber hearth)
- Secondary Accent: `#8FA88B` (matcha sage)
- Soft Danger / Rose: `#D97777`

### Theme 2: Warm Sepia *(Cozy Reading Mode)*
- Background: `#231C16`
- Surface / Card: `#2F261E`
- Elevated Surface: `#3A2F25`
- Border: `#4A3C30`
- Primary Text: `#F4E8D6`
- Muted Text: `#C2B09A`
- Primary Accent: `#E5A45B`
- Secondary Accent: `#96B08E`

### Theme 3: Sunlit Paper *(Daytime Light Mode)*
- Background: `#FBF6EE` (warm cream paper)
- Surface / Card: `#F2E9DC`
- Elevated Surface: `#EAE0D0`
- Border: `#DFD2BF`
- Primary Text: `#2B231D`
- Muted Text: `#6F6256`
- Primary Accent: `#C9732B` (accessible warm amber on light)
- Secondary Accent: `#5E7A5A`

### Typography & Shape
- Headings: Warm, readable serif or humanist display (`Fraunces` or `Lora` via `next/font/google`)
- Body / UI: Clean humanist sans (`Plus Jakarta Sans` or `Nunito Sans` via `next/font/google`)
- Rounded corners (`rounded-xl` / `rounded-2xl`), soft warm shadows, generous whitespace, gentle transitions (`duration-200`).
- Custom inline SVG Logo: A soft-cornered window/page frame with a glowing warm lamp/sun inside.

---

## 3. Technical Architecture (v1)
- **Framework:** Next.js (App Router) + TypeScript (`strict: true`)
- **Styling:** Tailwind CSS + CSS custom properties for instant theme switching (with zero flash of wrong theme)
- **Testing:** Vitest + React Testing Library (unit & component tests)
- **Persistence:** Clean repository pattern backed by `localStorage` (with SSR-safe hydration hooks and JSON Export/Import backup) so v1 runs 100% locally with zero external DB setup, while remaining easy to swap to Supabase later.
- **Data Sources:**
  1. **AniList GraphQL API** (`https://graphql.anilist.co`) — Free, no API key needed. Covers Anime, Manga (`countryOfOrigin: JP`), and Manhwa (`countryOfOrigin: KR`).
  2. **TMDB API** (via Next.js server route handler) — Used when `TMDB_API_KEY` is configured in `.env.local`.
  3. **Curated Built-in Catalog (`src/data/curatedCatalog.ts`)** — Rich, realistic fallback dataset (20+ Movies, Anime, Manga, and Manhwa with accurate cross-media links, "Continue the Story" chapter bridges, and mood tags) used seamlessly when offline, rate-limited, or when `TMDB_API_KEY` is absent.

---

## 4. Core v1 Features (In Scope)
1. **Cozy Home & Mood Discovery:** Time-of-day cozy greeting, "Continue Your Shelf" strip, Mood-based carousels (*Rainy Afternoon Comfort*, *2 AM Plot Twists*, *Warm Slice-of-Life*, *Slow-Burn Cinema*), and curated spotlights.
2. **Unified Search & Explore (`/explore`):** Search across Movies, Anime, Manga, and Manhwa simultaneously with instant filters (Medium, Mood, Status, Sort) and debounced input.
3. **Unified Story Hub (`/story/[id]`):** One detail page linking a story's Movie, Anime, Manga, and Manhwa adaptations together, featuring the **"Continue the Story" Bridge** (exact chapter/episode handoff), legal external watch/read links, and cross-media "Same Vibe" recommendations.
4. **Personal Shelf & Tracker (`/shelf`):** Track status (`In Progress`, `Plan to`, `Completed`, `Paused`, `Dropped`), `+1` episode/chapter stepper, 1–5 cozy ratings, personal notes, custom lists, cozy stats overview, and JSON Export/Import backup.

## 5. Explicit Non-Goals (Out of Scope for v1)
- No community forums, comments, chat, or social feeds.
- No authentication/login walls.
- No pirated video players or unauthorized manga image scrapers.
