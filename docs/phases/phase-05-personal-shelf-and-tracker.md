# Phase 05 — Personal Shelf & Progress Tracker

## Objective
Build the **Personal Shelf (`/shelf`)** and reactive client storage layer so users can track Movies, Anime, Manga, and Manhwa in one warm, unified diary—complete with `+1` progress steppers, cozy ratings, notes, custom lists, stats, and JSON backup/restore.

## Requirements
1. **Shelf Store & Repository (`src/lib/shelfStore.ts`)**
   - Clean React Context / external store backed by `localStorage` under a versioned key (e.g., `pokayori_shelf_v1`), with SSR-safe hydration.
   - Operations: `upsertEntry`, `removeEntry`, `incrementProgress`, `decrementProgress`, `setRating` (1–5 or null), `setNote`, `createCustomList`, `deleteCustomList`, `toggleItemInList`, `exportShelfJson`, `importShelfJson`.
   - **Smart Progress Rules:**
     - Progress never goes below `0`.
     - If `totalUnits` is known and progress reaches `totalUnits`, automatically offer or transition status to `Completed` (and cap at `totalUnits`).
     - If `totalUnits` is `null` (ongoing manga/manhwa), allow incrementing freely without error.
     - Adding an existing story updates it cleanly (zero duplicates).

2. **Personal Shelf Page (`/shelf`)**
   - **Cozy Stats Header:** Total stories tracked, breakdown by medium (Movies / Anime / Manga / Manhwa), total episodes/chapters logged, and completed count.
   - **Status Tabs:** `All`, `In Progress`, `Plan to`, `Completed`, `Paused`, `Dropped` — plus a **Medium filter** (`All`, `Movies`, `Anime`, `Manga`, `Manhwa`) and search-within-shelf input.
   - **Interactive Shelf Cards / Rows:**
     - One-tap `-` / `+1` progress stepper with visual progress bar (when `totalUnits` is known).
     - Status dropdown, 1–5 cozy amber star/lamp rating selector, expandable personal note editor (auto-saved cleanly), and remove confirmation.
   - **Custom Cozy Lists Section:** Create named shelves (e.g., *"Rainy Sunday Favorites"*, *"Peak Manhwa"*) and assign/filter tracked titles.
   - **Backup & Restore Controls:**
     - **Export JSON** downloads `pokayori-shelf-backup-YYYY-MM-DD.json`.
     - **Import JSON** validates schema strictly before merging/restoring, showing a clear error toast if malformed JSON is uploaded.

3. **Cross-App Integration**
   - Ensure the Home page's `"Continue Your Shelf"` strip, `StoryCard`'s quick `+ Shelf` button, and `/story/[id]`'s tracker bar all stay live-synced with `shelfStore`.

## Automated Tests Required
- Store unit tests: add/update without duplicates, `+1`/`-1` bounds (0 floor, `totalUnits` cap, `null` totalUnits handling), auto-complete behavior, custom list assignment.
- JSON Export/Import tests: valid backup restores cleanly; corrupted/malformed JSON is rejected safely without wiping existing shelf data.
- Component tests for `/shelf` filtering by status + medium and empty state CTAs.

## Phase-Specific Audit Focus
- Test `localStorage` corruption recovery (manually corrupted JSON in `localStorage` should not crash the app).
- Test rapid `+1` clicking and reloading the page to verify persistence and zero hydration warnings.
- Run `AUDIT_CHECKLIST.md` completely and save `audits/phase-05-audit.md`.
