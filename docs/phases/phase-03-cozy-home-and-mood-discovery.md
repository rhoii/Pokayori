# Phase 03 — Cozy Home & Mood-Based Discovery

## Objective
Build the welcoming **Pokayori Home Page (`/`)** and the unified **Explore & Search Page (`/explore`)** so users can effortlessly browse Movies, Anime, Manga, and Manhwa by cozy mood, medium, or instant search.

## Requirements
1. **Cozy Home Page (`/`)**
   - **Time-of-Day Cozy Greeting Banner:** Warm greeting (*"Good morning" / "Cozy afternoon" / "Quiet evening" / "Late-night story time"*) computed safely on the client after mount (with a neutral warm SSR fallback like *"Welcome back to Pokayori"*) so there is **zero hydration mismatch**.
   - **Quick-Jump Search Bar** right in the hero that navigates to `/explore?q=...` on submit.
   - **"Continue Your Shelf" Strip:** Reads active in-progress items from the shelf store (shows a gentle inviting cozy prompt to add your first story if empty).
   - **Mood-Based Discovery Picker & Carousels:** Interactive mood pills (*Rainy Afternoon Comfort*, *2 AM Plot Twists*, *Warm Slice-of-Life*, *Slow-Burn Cinema*, *Bittersweet Beauty*, *Grand Adventure*) that filter or highlight curated cross-media rows—mixing Movies, Anime, Manga, and Manhwa together by *atmosphere*.
   - **Cross-Media Spotlight Card:** Highlights a featured franchise that spans multiple mediums (e.g., Anime + Manga or Movie + Manhwa) with a direct link to its Unified Story Hub.

2. **Reusable `StoryCard` Component**
   - Displays `SafeCoverImage`, `MediaTypeBadge`, title (clamped to 2 lines), year, unit count (`12 eps`, `145 ch`, `125 min`), mood chip, and a quick-action `+ Shelf` / `On Shelf` button.
   - Subtle warm hover elevation and keyboard focus ring.

3. **Unified Explore & Search Page (`/explore`)**
   - URL-synced filter state (`?q=`, `?media=`, `?mood=`, `?sort=`) so links are shareable and browser Back/Forward works cleanly.
   - Debounced search input (300ms) querying `/api/catalog` with loading skeletons and abortable fetches (`AbortController`) to prevent race conditions when typing fast.
   - Filter bar for **Medium** (`All`, `Movies`, `Anime`, `Manga`, `Manhwa`), **Mood**, and **Sort** (`Recommended`, `Highest Rated`, `Newest`, `Title A–Z`).
   - Clear "Reset filters" button and warm, helpful empty state when no results match.

## Automated Tests Required
- Home page renders greeting without hydration error and switches mood filter cleanly.
- Explore page debounces search input, updates query results, filters by `mediaType` (`manhwa`, `movie`, etc.), and shows empty state when no items match.
- `StoryCard` truncates long titles cleanly and displays correct unit labels for each medium.

## Phase-Specific Audit Focus
- Test rapid typing in `/explore` search to confirm stale responses never overwrite newer results (`AbortController`).
- Test direct navigation to `/explore?media=manhwa&mood=late-night-thriller` to verify URL hydration.
- Inspect mobile (`375px`) horizontal carousels and filter wrapping—zero horizontal page overflow.
- Run `AUDIT_CHECKLIST.md` completely and save `audits/phase-03-audit.md`.
