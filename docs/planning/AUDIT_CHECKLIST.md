# Mandatory End-of-Phase Audit Checklist

Run this full checklist after completing **every** phase. Write results to `audits/phase-XX-audit.md`. Do NOT mark a phase `"passed"` until all P0 and P1 issues are resolved.

---

## 1. Automated Quality Gates (Must All Pass)
- [ ] `npx tsc --noEmit` — 0 TypeScript errors
- [ ] `npm run lint` — 0 ESLint errors
- [ ] `npm test` — All unit & component tests pass (including tests from prior phases)
- [ ] `npm run build` — Clean production Next.js build with 0 fatal errors

## 2. Runtime & Hydration Checks
- [ ] No React hydration mismatch warnings (especially around `localStorage`, theme switching, or time-of-day greetings)
- [ ] No uncaught console errors or unhandled promise rejections
- [ ] All internal routes return HTTP 200 (and invalid IDs render a cozy custom 404/not-found state, not a crash)

## 3. Edge-Case & Resilience Audit
- [ ] **Missing/Null Data:** Titles with missing synopsis, missing cover image, missing release year, or 0 chapters render graceful cozy fallbacks
- [ ] **Offline / No API Key:** App renders rich content cleanly when `TMDB_API_KEY` is missing or external APIs fail/timeout
- [ ] **Rate Limits / Caching:** API calls use caching and debouncing so typing fast doesn't spam endpoints
- [ ] **State Integrity:** Adding the same title to the shelf twice updates it cleanly instead of duplicating; episode/chapter steppers never go below `0` or crash when `totalUnits` is unknown (`null`)
- [ ] **Empty States:** Empty search results, empty shelf tabs, and empty custom lists show warm, helpful CTAs
- [ ] **Long Text & Overflow:** Very long anime/manhwa titles truncate cleanly without breaking card grids

## 4. Cozy UI, Responsive & Accessibility Audit
- [ ] Verified layout across Mobile (`375px`), Tablet (`768px`), and Desktop (`1440px`) — no horizontal scrollbars
- [ ] Verified all 3 themes (`Midnight Lamp`, `Warm Sepia`, `Sunlit Paper`) have readable contrast
- [ ] Interactive controls have visible keyboard focus rings, `aria-label`s for icon-only buttons, and semantic HTML
- [ ] External watch/read links use `target="_blank" rel="noopener noreferrer"` and validate `https://` protocol

---

## Audit Report Template (`audits/phase-XX-audit.md`)

```markdown
# Phase XX Audit Report

- **Date:** YYYY-MM-DD
- **Verdict:** PASSED

## Verification Commands
- `npx tsc --noEmit`: PASS
- `npm run lint`: PASS
- `npm test`: PASS (X/X tests)
- `npm run build`: PASS

## Bugs & Edge Cases Found
1. [P1] Description of bug/edge case found -> How it was fixed.
2. ...

## Remaining Notes / Follow-ups
- None (or non-blocking P2 polish notes for Phase 06).
```
