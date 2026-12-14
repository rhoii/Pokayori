# Phase 01 — Foundation & Cozy Design System

## Objective
Scaffold the Next.js + TypeScript + Tailwind CSS + Vitest project in the current workspace and establish **Pokayori's** warm, cozy visual design system, 3-theme switcher, custom SVG logo, and responsive app shell.

## Requirements
1. **Project Setup**
   - Initialize Next.js (App Router, TypeScript `strict: true`, Tailwind CSS, ESLint) in the project root (preserving `MASTER_LOOP.md`, `BRAND_AND_SPEC.md`, `AUDIT_CHECKLIST.md`, `STATE.json`, `phases/`, and `audits/`).
   - Configure Vitest + React Testing Library (`npm test` script) with jsdom environment.
   - Configure `next.config.*` to allow external poster images safely (e.g., `s4.anilist.co`, `image.tmdb.org`, plus safe fallback component).

2. **Cozy Design Tokens & 3-Theme System**
   - Implement CSS custom properties for all 3 themes defined in `BRAND_AND_SPEC.md`:
     - `midnight-lamp` (default)
     - `warm-sepia`
     - `sunlit-paper`
   - Build a `ThemeProvider` + `ThemeSwitcher` persisted in `localStorage` with an inline head script (or SSR-safe mechanism) to prevent flash of unstyled/wrong theme and avoid React hydration mismatches.
   - Load warm Google Fonts via `next/font/google` (`Fraunces` for display headings, `Plus Jakarta Sans` for body UI).

3. **Brand & App Shell**
   - Create `PokayoriLogo` (inline SVG: rounded window/page frame with a glowing warm lamp/sun inside).
   - Build a clean, responsive top navigation bar (and mobile-friendly bottom nav or drawer) linking to:
     - Home (`/`)
     - Explore (`/explore`)
     - My Shelf (`/shelf`)
   - Include a warm footer with brand story (*"A warm, cozy day made for stories"*) and theme toggle.
   - Create reusable cozy UI primitives in `src/components/ui/`: `Button`, `Card`, `Badge`, `MediaTypeBadge` (distinct warm colors for Movie, Anime, Manga, Manhwa), `Skeleton`, and `SafeCoverImage` (graceful illustrated fallback if poster URL is missing or fails to load).
   - Create a cozy custom `not-found.tsx` and `error.tsx` boundary.

4. **Placeholder Routes (Cleanly Wired)**
   - Ensure `/`, `/explore`, and `/shelf` render clean themed layouts using the shared shell so navigation works end-to-end with zero 404s.

## Automated Tests Required
- ThemeProvider toggles cleanly between `midnight-lamp`, `warm-sepia`, and `sunlit-paper` and persists to `localStorage`.
- `SafeCoverImage` renders its cozy fallback when `src` is null/empty or triggers `onError`.
- Navigation links render with correct `href`s and active states.

## Phase-Specific Audit Focus
- Check for **zero hydration warnings** when toggling themes and reloading.
- Verify no horizontal overflow at `375px`, `768px`, and `1440px`.
- Verify readable contrast across all 3 themes.
- Run `AUDIT_CHECKLIST.md` completely and save `audits/phase-01-audit.md`.
