# Phase 06 — Polish, Accessibility & Final E2E Audit

## Objective
Perform a comprehensive end-to-end polish, accessibility, performance, and resilience pass across the entire **Pokayori** application, ensuring every route, theme, interaction, and edge case is rock-solid for daily use.

## Requirements
1. **Visual & Micro-Interaction Polish**
   - Review every route (`/`, `/explore`, `/story/[id]`, `/shelf`, `not-found`) across all 3 cozy themes (`Midnight Lamp`, `Warm Sepia`, `Sunlit Paper`).
   - Ensure consistent spacing, typography hierarchy, loading skeletons, toast/feedback messages (e.g., *"Added to your shelf"*, *"Backup exported"*), and smooth transitions.
   - Verify custom SVG favicon / app icon and clean page `<title>` & `<meta name="description">` per route (including dynamic titles on `/story/[id]`).

2. **Accessibility & Keyboard Navigation**
   - Add a `"Skip to main content"` link for keyboard users.
   - Verify all icon-only buttons, theme toggles, steppers, and rating stars have clear `aria-label`s and visible focus rings.
   - Verify modals/drawers/popovers close cleanly on `Escape`.

3. **Full Edge-Case & Resilience Hardening**
   - Verify clean behavior when:
     - `TMDB_API_KEY` is missing
     - AniList API is unreachable or returns HTTP 429
     - User visits `/story/invalid-id-999`
     - User imports an invalid JSON file on `/shelf`
     - User clears `localStorage` or has corrupted `localStorage` data
   - Audit bundle hygiene: remove unused files, dead code, leftover `console.log`s, and any `TODO` comments.

4. **Final Project Documentation**
   - Update the app's `README.md` (or create `APP_GUIDE.md` if preserving the kit `README.md`) with clear instructions for running Pokayori locally (`npm install`, `npm run dev`, optional `TMDB_API_KEY`, running tests, and building for production).

## Automated Tests Required
- Run the **entire** Vitest suite across Phases 01–05 plus new integration tests covering end-to-end flows:
  1. Home → Explore filter → Open Story Hub → Follow "Continue the Story" Bridge → Add to Shelf → Increment progress on `/shelf` → Export JSON.
  2. Theme persistence across all 3 themes.
  3. Error boundary & invalid route handling.

## Final Release Audit Gate
- Run all commands cleanly:
  - `npx tsc --noEmit`
  - `npm run lint`
  - `npm test`
  - `npm run build`
- Complete every checkbox in `AUDIT_CHECKLIST.md` and write `audits/phase-06-audit.md`.
- Mark Phase 6 `"passed"` in `STATE.json` and append the final release summary to `CHANGELOG.md`.
