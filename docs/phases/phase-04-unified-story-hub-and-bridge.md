# Phase 04 — Unified Story Hub & "Continue the Story" Bridge

## Objective
Build Pokayori's signature **Unified Story Hub (`/story/[id]`)**—one cozy page that connects a story's Movie, Anime, Manga, and Manhwa versions, features the **"Continue the Story" Bridge**, provides legal watch/read links, and surfaces cross-media "Same Vibe" recommendations.

## Requirements
1. **Unified Story Hub (`/story/[id]`)**
   - Warm atmospheric header with blurred banner backdrop (with cozy gradient fallback if banner is missing), crisp `SafeCoverImage` poster, `MediaTypeBadge`, title + native title, year, status, runtime/episode/chapter count, and mood tags.
   - Clean synopsis section (expandable if long) and genres/tags.
   - Prominent **Add to Shelf / Progress Quick-Control** bar right on the detail page (syncs with the Shelf store).

2. **Connected Formats Bar ("In This Story World")**
   - If the story belongs to a `franchiseId` with other mediums (e.g., an Anime linked to its Manga/Manhwa or Movie adaptation), display warm interactive sibling cards letting the user switch seamlessly between formats (e.g., *Anime → Manga → Movie*).

3. **"Continue the Story" Bridge Widget**
   - When `StoryBridge` data exists for the current title, render a dedicated amber-accented cozy card:
     - Example: *"Finished Anime Season 1 (Ep 12)? Continue seamlessly at Manhwa Chapter 45."*
     - Includes a one-click **"Jump to Adaptation"** link to that sibling's Story Hub page.
   - If no bridge exists for a standalone movie/title, cleanly omit the bridge box (no awkward empty placeholder).

4. **Legal "Where to Watch / Read" Links**
   - Display verified `https://` external links (Crunchyroll, Netflix, Webtoon, MANGA Plus, AniList, TMDB, etc.) with `target="_blank" rel="noopener noreferrer"` and safe URL validation.

5. **Cross-Media "Same Vibe" Recommendations**
   - Recommend 4–6 related titles that share the same **MoodTags**—intentionally prioritizing *other mediums* (e.g., on a Thriller Movie page, recommend Thriller Manhwa & Anime alongside other Movies) to showcase Pokayori's cross-media discovery.

## Automated Tests Required
- Story Hub renders full metadata, sibling format links, and the "Continue the Story" bridge when bridge data exists.
- Story Hub omits the bridge cleanly for standalone titles and renders cozy `not-found` UI for invalid IDs.
- External link sanitizer rejects non-`https://` URLs (e.g., `javascript:`).
- "Same Vibe" recommendations exclude the current story ID and surface cross-media matches.

## Phase-Specific Audit Focus
- Test navigating between sibling formats (e.g., Anime → Manga → back) to verify state and scroll behavior.
- Test titles with missing banners, missing native titles, and very long synopses.
- Run `AUDIT_CHECKLIST.md` completely and save `audits/phase-04-audit.md`.
