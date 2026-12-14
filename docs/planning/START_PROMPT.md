# Starting Prompt for Your Agentic IDE

Copy and paste the prompt below into your agentic IDE after extracting this zip into your project folder:

---

```text
You are autonomously building **Pokayori**, a cozy unified platform for Movies, Anime, Manga, and Manhwa (no community/social features in v1).

Read `MASTER_LOOP.md`, `BRAND_AND_SPEC.md`, `AUDIT_CHECKLIST.md`, and `STATE.json` first.

Execute the autonomous build loop from the current pending phase in `STATE.json` all the way through Phase 6 while I am away:
1. For each phase, read its spec in `phases/`, implement every requirement cleanly with no stubs or TODOs, and write automated tests.
2. After finishing each phase, DO NOT move on immediately — run the full `AUDIT_CHECKLIST.md` audit: execute typecheck (`npx tsc --noEmit`), lint (`npm run lint`), tests (`npm test`), and production build (`npm run build`), then actively inspect for bugs, hydration mismatches, responsive overflow, and edge cases.
3. Fix every P0/P1 issue you find, re-run verification, and write a detailed audit report to `audits/phase-XX-audit.md`.
4. Update `STATE.json` (marking the phase `passed`) and `CHANGELOG.md`, then automatically proceed to the next phase without pausing for my input.

Stop only when all 6 phases are `passed` and the final production build & test suite are green, then give me a concise summary of what was built and any bugs caught and fixed along the way.
```
