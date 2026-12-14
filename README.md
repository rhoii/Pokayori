# Pokayori — Autonomous Agentic IDE Prompt Loop Kit

This kit instructs your agentic IDE to autonomously build **Pokayori** (*Movies, Anime, Manga & Manhwa under one cozy roof*) **phase by phase**, running a strict **bug-hunt, edge-case, and build audit** after every single phase before moving on.

> **Scope Note:** Community/social lounges are intentionally excluded from v1 per project scope.

---

## Quick Start

1. **Extract** this zip into a new, empty project folder (for example, `pokayori/`).
2. **Open** that folder in your agentic IDE.
3. *(Optional)* If you have a free TMDB API key for live movie data, create `.env.local` with:
   ```env
   TMDB_API_KEY=your_tmdb_key_here
   ```
   > **No API key required to start:** AniList works with no key, and Pokayori includes a rich curated fallback dataset + cross-media bridge mappings so the app works 100% out-of-the-box even offline or without keys.
4. **Paste the Starting Prompt** (provided in chat, or copy it from `START_PROMPT.md`) into your IDE agent and let it run while you are away.

---

## What's Inside

| File | Purpose |
| :--- | :--- |
| `START_PROMPT.md` | Copy-paste starting prompt to launch the autonomous loop |
| `MASTER_LOOP.md` | Rules, loop controller, retry policy, and anti-shortcut guardrails |
| `BRAND_AND_SPEC.md` | Pokayori brand identity, cozy design tokens, architecture & non-goals |
| `AUDIT_CHECKLIST.md` | Mandatory QA, bug-hunt, and edge-case checklist run after every phase |
| `STATE.json` | Live progress tracker updated automatically by the agent |
| `phases/phase-01` .. `phase-06` | Self-contained build instructions for each phase |

---

## Monitoring Progress When You Return

- Check `STATE.json` to see which phases are `passed`.
- Open `audits/phase-01-audit.md` through `audits/phase-06-audit.md` to inspect what the agent tested, what bugs it caught, and how it fixed them.
- Run `npm run dev` to explore **Pokayori** in your browser.

## Online episode API

Pokayori can use a configured online episode API while continuing to run on localhost
with the existing Next.js backend. Set ONLINE_ANIME_API_URL in .env.local to an
HTTPS endpoint you are authorized to use. The application requests that endpoint
with title, year, episode, alternative title (when available), and MAL ID (when
available).

Example response format (illustrative URLs only):

    {"options":[{"url":"https://media.example/episode-2.m3u8","hls":true,"label":"720p","tracks":[{"src":"https://media.example/en.vtt","label":"English"}]}]}

Direct HTTPS MP4, WebM, M4V and HLS are supported. The remote media server must
permit browser playback and cross-origin HLS requests. No separate app or download
is needed. Automatic mode includes this source. No API is bundled or assumed to
be available. Empty results and upstream errors are reported separately.
