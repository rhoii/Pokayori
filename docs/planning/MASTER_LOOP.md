# MASTER LOOP — Autonomous Phase-by-Phase Execution Protocol

You are operating in **unattended autonomous mode** to build **Pokayori** from start to finish. Follow this protocol strictly without waiting for human input unless you hit an unrecoverable environment blocker.

---

## Core Loop Algorithm

Repeat until all phases in `STATE.json` have `"status": "passed"`:

1. **Read State**
   - Open `STATE.json`, `BRAND_AND_SPEC.md`, and `AUDIT_CHECKLIST.md`.
   - Find the first phase whose `status` is not `"passed"`.
   - Mark that phase `"status": "in_progress"` in `STATE.json`.

2. **Execute Phase**
   - Read the phase specification file in `phases/phase-XX-*.md`.
   - Implement every requirement cleanly, adhering strictly to `BRAND_AND_SPEC.md` (cozy design tokens, TypeScript strictness, no community features, no placeholders or `TODO` stubs).

3. **Run Mandatory Phase Audit (DO NOT SKIP)**
   - Update the phase status in `STATE.json` to `"auditing"`.
   - Run all verification commands:
     - `npm run lint`
     - `npx tsc --noEmit`
     - `npm test` (unit/component tests for this phase and all previous phases)
     - `npm run build`
   - Walk through **every item** in `AUDIT_CHECKLIST.md` relevant to the current phase.
   - Actively hunt for bugs and edge cases:
     - Hydration mismatches (SSR vs `localStorage` / time-of-day greetings)
     - Null/undefined API fields, missing cover images, broken URLs
     - API rate limits, network errors, or missing `TMDB_API_KEY`
     - Duplicate shelf entries, negative/overflow chapter counts, rapid clicks
     - Responsive overflow on mobile (375px), tablet (768px), desktop (1440px)
     - Color contrast and keyboard focus states across all 3 cozy themes

4. **Fix & Re-Verify Loop**
   - If **any** P0 (crash, build/type failure, broken core flow) or P1 (visual breakage, unhandled edge case, state bug) issue is found:
     - Fix the issue immediately.
     - Re-run tests, typecheck, lint, and build.
     - Repeat up to **3 audit-fix cycles** per phase until clean.

5. **Write Phase Audit Report**
   - Create `audits/phase-XX-audit.md` documenting:
     - Commands run and their pass/fail status
     - Bugs & edge cases discovered during audit
     - Fixes applied
     - Final verdict (`PASSED`)

6. **Advance State & Continue**
   - Update `STATE.json`: set phase `"status": "passed"`, record `"audit_report"` path and timestamp, and increment `"current_phase"`.
   - Append a short summary entry to `CHANGELOG.md`.
   - **Immediately proceed to the next phase** without pausing to ask the user.

---

## Hard Guardrails (Never Violate)

- **No Stubs / Fake Buttons:** Every visible button, filter, tab, and link must work or clearly navigate to a real view.
- **No Community Scope Creep:** Do NOT build user accounts, forums, comments, chat, or social feeds in v1.
- **No Illegal Media Hosting:** Never scrape or embed pirated streams/scans. Use legal external links and metadata APIs (AniList + TMDB + curated fallback dataset).
- **Zero-Key Resilience:** The app MUST run, build, and feel rich even if `TMDB_API_KEY` is unset or the machine is offline.
- **Never Silence Errors:** Do not use `@ts-ignore`, `eslint-disable` to hide real bugs, or empty `catch {}` blocks without fallback handling.
