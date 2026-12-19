---
name: Pokayori
description: A little warmth through stories — The Midnight Bookshop design system.
colors:
  lantern-amber: "#e59a52"
  lantern-amber-hover: "#f0ab6a"
  lantern-amber-ink: "#110f0d"
  espresso-night: "#110f0d"
  espresso-surface: "#1a1714"
  espresso-elevated: "#24201c"
  espresso-border: "#2e2823"
  warm-cream: "#f2ebe1"
  warm-taupe-muted: "#a3978a"
  sage-leaf: "#8da889"
  terracotta-rose: "#d97777"
  warm-ochre-warning: "#e0a958"
  sepia-bg: "#1d1712"
  sepia-surface: "#271f18"
  sepia-elevated: "#322820"
  sepia-border: "#413429"
  sepia-ink: "#f4e8d6"
  sepia-muted: "#bca992"
  sepia-accent: "#e5a45b"
  paper-bg: "#f8f3ea"
  paper-surface: "#efe7da"
  paper-elevated: "#e5dac9"
  paper-border: "#d2c2ac"
  paper-ink: "#1f1914"
  paper-muted: "#594d41"
  paper-accent: "#b85d19"
typography:
  display:
    fontFamily: "Newsreader, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Newsreader, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Newsreader, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 600
    lineHeight: 1.35
    letterSpacing: "-0.005em"
  body:
    fontFamily: "'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "'Plus Jakarta Sans', 'Segoe UI', system-ui, -apple-system, sans-serif"
    fontSize: "0.75rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "0.02em"
rounded:
  xs: "6px"
  sm: "8px"
  control: "10px"
  md: "12px"
  lg: "16px"
  pill: "9999px"
spacing:
  xs: "4px"
  sm: "8px"
  md: "16px"
  lg: "24px"
  xl: "32px"
components:
  button-primary:
    backgroundColor: "{colors.lantern-amber}"
    textColor: "{colors.lantern-amber-ink}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    typography: "{typography.body}"
  button-primary-hover:
    backgroundColor: "{colors.lantern-amber-hover}"
  button-secondary:
    backgroundColor: "{colors.espresso-surface}"
    textColor: "{colors.warm-cream}"
    rounded: "{rounded.control}"
    padding: "8px 16px"
    typography: "{typography.body}"
  button-secondary-hover:
    backgroundColor: "{colors.espresso-elevated}"
  select-trigger:
    backgroundColor: "{colors.espresso-surface}"
    textColor: "{colors.warm-cream}"
    rounded: "{rounded.control}"
    padding: "6px 12px"
    height: "40px"
  card-surface:
    backgroundColor: "{colors.espresso-surface}"
    textColor: "{colors.warm-cream}"
    rounded: "{rounded.lg}"
    padding: "16px"
  badge-accent:
    backgroundColor: "{colors.espresso-elevated}"
    textColor: "{colors.lantern-amber}"
    rounded: "{rounded.pill}"
    padding: "2px 10px"
---

# Design System: Pokayori

## Overview

**Creative North Star: "The Midnight Bookshop"** *(50% Midnight Cinema & Folio · 35% The Lantern Bookshop · 15% Quiet Studio)*

Pokayori feels like an independent Japanese bookstore with a private cinema upstairs—intimate, sophisticated, tactile, and unhurried. Story artwork and editorial serif typography lead every surface, supported by warm matte espresso, honeyed sepia, and sunlit-paper materials where chrome recedes.

The system rejects generic SaaS dashboards, excessive cards and pills, decorative gradient blobs, ubiquitous glassmorphism, and repetitive rails. Wood and paper tactility are reserved selectively for reading and My Shelf experiences.

**Key Characteristics:**
- Three cohesive lighting themes (**Midnight Lamp**, **Warm Sepia**, **Sunlit Paper**) via CSS custom properties (`data-theme`).
- Literary **Newsreader** serif display headings paired with crisp **Plus Jakarta Sans** UI and body copy.
- Unified `1280px` (`max-w-7xl`) editorial container aligning navigation, content, and footer.
- Accessible shared primitives (`Modal` with focus trap/restore, `ToastProvider`, `Select`, `EmptyState`) and `44×44px` coarse-pointer touch targets.
- Soft, physically natural GPU motion (`--ease-out-expo`) with full `prefers-reduced-motion` support.

## Colors

Pokayori uses a single warm amber primary accent paired with calm sage, ochre, and rose semantic accents over three theme-switched neutral ladders.

### Primary
- **Lantern Amber** (`#e59a52` / hover `#f0ab6a`): Primary CTAs, active navigation underlines, progress indicators, bookmark ribbons, and `--focus-ring` (`#e5a45b` in Warm Sepia, `#b85d19` in Sunlit Paper).
- **Lantern Amber Ink** (`#110f0d`): High-contrast ink on Lantern Amber controls (`#14100c` in Warm Sepia, `#fffaf4` in Sunlit Paper).

### Neutral (Three Themes)
- **Midnight Lamp (Default)**: **Espresso Night** (`#110f0d`) canvas, **Espresso Surface** (`#1a1714`), **Espresso Elevated** (`#24201c`), **Espresso Border** (`#2e2823`), **Warm Cream** (`#f2ebe1`), and **Warm Taupe Muted** (`#a3978a`).
- **Warm Sepia**: Medium roasted canvas (`#1d1712`), warm surface (`#271f18`), elevated (`#322820`), border (`#413429`), parchment ink (`#f4e8d6`), and muted (`#bca992`).
- **Sunlit Paper**: Warm ivory canvas (`#f8f3ea`), paper surface (`#efe7da`), elevated (`#e5dac9`), border (`#d2c2ac`), dark espresso ink (`#1f1914`), and muted (`#594d41`).

### Semantic & Overlay Tokens
- **Sage Leaf** (`#8da889` / Sepia `#96b08e` / Paper `#486444`): Completion, watched state, and success toasts.
- **Terracotta Rose** (`#d97777` / Sepia `#dc827b` / Paper `#a83c3c`): Destructive actions, errors, and favorite emblems.
- **Warm Ochre Warning** (`#e0a958` / Sepia `#e5b265` / Paper `#a96314`): Non-blocking warnings and fallback notices.
- **Scrims & Overlays**: `--scrim` (`rgba(10, 8, 7, 0.68)` dark / `rgba(24, 18, 12, 0.48)` light), `--scrim-soft`, `--overlay-ink`, and `--overlay-muted` replace ad-hoc `#000`/`#fff` overlay values.

### Named Rules
**The Semantic Surface Rule.** All application surfaces, inputs, scrims, and focus rings must consume theme CSS custom properties—never hardcoded `#000`, `#fff`, or `zinc-*` utilities.

## Typography

**Display / Body Fonts:** **Newsreader** (`--font-display`, optical serif with italic support) for story titles, shelf headings, and editorial display copy, paired with **Plus Jakarta Sans** (`--font-sans`) for UI controls, metadata, and body text.

### Hierarchy
- **Display** (`600`, `2rem`, `1.18` line-height, `-0.02em` tracking): Page titles (`My Shelf`, `Explore`) and hero story titles.
- **Headline** (`600`, `1.5rem`, `1.25` line-height, `-0.015em` tracking): Modal headings, empty states, and major section titles.
- **Title** (`600`, `1.0625rem`, `1.35` line-height, `-0.005em` tracking): Card titles, preview headings, and rail titles.
- **Body** (`400`, `0.875rem`, `1.55` line-height): Synopses, button labels, and primary controls (`65–75ch` reading measure).
- **Label** (`500`, `0.75rem` minimum, `1.35` line-height, `0.02em` tracking): Metadata captions, format tags, and progress counters (`tabular-nums`).

**The 12px Floor Rule.** Standard UI copy and metadata never drop below `0.75rem` (`12px`); sub-12px sizing is reserved strictly for physical book-spine watermarks (`aria-hidden`).

## Layout

All pages share a unified **`1280px` (`max-w-7xl`)** horizontal container across the sticky editorial header (`64px` height, `border-b border-border-subtle`, gentle scroll-down hide / scroll-up reveal, disabled under `prefers-reduced-motion`), `<main>`, and `<footer>`, with `20px` mobile gutters (`px-5`), `32px` tablet gutters (`sm:px-8`), and `40px` desktop gutters (`lg:px-10`). Mobile views use a fixed 5-item bottom bar (`Home`, `Explore`, `Search`, `Shelf`, `Settings`) with `44px+` touch targets and `6.5rem + env(safe-area-inset-bottom)` clearance.

## Elevation & Depth

Pokayori relies on quiet tonal layering (`--bg` -> `--surface` -> `--elevated`) with `1px` `--border` hairlines, reserving shadows for floating overlays, interactive cards, and physical shelf depth.

### Shadow Vocabulary
- **`--shadow-sm` (`cozy-sm`)**: Resting surface elevation (`0 4px 16px -8px rgba(0, 0, 0, 0.32)`).
- **`--shadow-md` (`cozy`)**: Card hover lift (`0 10px 30px -12px rgba(0, 0, 0, 0.44)`).
- **`--shadow-lg`**: Floating dropdowns, popovers, and global toasts (`0 16px 44px rgba(0, 0, 0, 0.52)`).
- **`--shadow-modal`**: Centered dialogs over `--scrim` (`0 28px 72px rgba(0, 0, 0, 0.66)`).

## Shapes

Restrained radii keep controls crisp without turning every element into a bubbly card:
- **Inner edges & tags (`6px`)**: Subtle cover corners and tags.
- **Compact controls (`8px`)**: `sm` buttons and menu options.
- **Form controls (`10px`)**: `md`/`lg` buttons, `Select` triggers, and search inputs.
- **Panels & cards (`12px`–`16px`)**: Story cards (`12px`), modals/popovers (`12px`), and feature containers (`16px`).
- **Pills (`9999px`)**: Badges and circular icon buttons.

## Components

- **Modal (`Modal.tsx`)**: Shared accessible dialog with focus trapping (`Tab`/`Shift+Tab`), focus restoration on close, `Escape` dismissal, backdrop click, scroll lock, and `center` or `bottom-sm-center` mobile sheet placement. Used by `ReaderModal`, `QuickSearchModal`, `SettingsModal`, and `BookshelfPreviewModal`.
- **Toast (`Toast.tsx`)**: Global `ToastProvider` + `useToast()` supporting `default`, `success`, and `error` tones with optional action buttons (such as `Undo`).
- **EmptyState (`EmptyState.tsx`)**: Calm editorial empty/error presentation with optional icon, `Headline` title, muted body copy, and primary recovery action.
- **Buttons (`Button.tsx`)**: `primary`, `secondary`, `ghost`, and `danger` variants (`sm`, `md`, `lg`) with `active:scale-[0.97]` tactile feedback and `10px` control radius.
- **Select (`Select.tsx`)**: Portal-rendered accessible listbox with keyboard navigation, type-ahead, and collision repositioning.
- **Global Navigation & Search (`AppShell.tsx`, `QuickSearchModal.tsx`, `ThemeSwitcher.tsx`)**: Sticky full-width editorial header with `Newsreader` wordmark, `Home` / `Explore` / `My Shelf` links, unified search trigger (`/`, `Ctrl+K`, `Cmd+K`) opening `QuickSearchModal` (with cached/deduplicated `/api/catalog` queries, recent-search removal, shelf progress badges, and keyboard navigation), `ThemeSwitcher`, and `Settings`.
- **Settings (`SettingsClient.tsx`)**: Six-category preferences studio (`Appearance`, `Playback`, `Reading`, `Library & History`, `Accessibility`, `Data Management`) reading/writing `readerPrefs.ts` as the single source of truth for reading layout, direction, and all 4 column widths.
- **Bookmark Toggle Convention**: Quick-bookmark actions (`StoryCard`, `StoryRecommendations`, `StoryHubClient`) toggle shelf membership cleanly and surface immediate `useToast()` feedback with `Undo`, using standardized labels (`Saved for later`, `On hold`, `Archived`).
- **Homepage (`HomeClient.tsx`, `StoryCard.tsx`)**: Five curated editorial sections (`Featured Story` theme-aware framed stage with pointer/touch swiping, `Continue Your Story` with 16:9 watch / 2:3 read resume cards, `Discover Tonight` inline tabbed carousel with animated amber underline, `From Screen to Page` paired adaptation cards, and `Worth Getting Lost In` spotlight + 4-card grid). `StoryCard` keeps 2:3 artwork unobstructed (`12px` radius), minimal format badge, top-right bookmark toggle, and `Newsreader` title.
- **Explore & Discovery (`ExploreClient.tsx`, `EditorialSpread.tsx`, `StoryCard.tsx`, `Select.tsx`)**: Editorial `Explore` header with `Newsreader` physical-bookmark category index (`All`, `Movies`, `TV`, `Anime`, `Donghua`, `Manga`, `Manhwa`) featuring a sliding notched amber bookmark marker (`300ms` ease-out); single recessed catalogue bar combining borderless search with lightweight `ghost` filters (`Status`, `Genre`, `Year`, `Mood`); quiet secondary row with result count + `Reset` on the left and `Sort by` + `Surprise me` on the right; alternating asymmetric 7-story editorial spreads (`Recommended`) and 6-column scan grid (search/explicit sorts), diversified adaptation placement, compact 500ms portal preview, `EmptyState`, scroll restoration, and floating Back-to-Top button.
- **Story Details (`StoryHubClient.tsx`, `StoryRecommendations.tsx`)**: Cinematic panoramic backdrop spread (`bannerImage` with soft theme fade or warm-lantern fallback) with an overlapping `7.5–10.5rem` physical-depth portrait cover (`-mt-14`/`-mt-20`, amber bookmark ribbon when saved); consolidated `Newsreader` title, essential metadata, immediate `Watch`/`Start reading`/`Continue` + `Save` + `Favorite` actions, synopsis, non-redundant supporting metadata (creator/director/author/genres/collections), and understated external text links (`Crunchyroll`, `AniList`); cohesive `Continue the story` section pairing direct sequels and verified cross-media adaptations side by side; deduplicated `Related titles` (compact horizontal entries for 1–2 items, draggable portrait carousel for 3+); and thematically ranked `More like [Story title]` recommendations.
- **Watch (`StoryPlayer.tsx`, `EpisodePicker.tsx`, `ScreeningControls.tsx`)**. The 16:9 player leads the page at every size, with a viewport-based width limit and a wider Cinema setting. Story title, season and episode, and direct episode navigation sit below it. One compact toolbar holds source selection, audio and automatic progression where supported, Dim lights, and Settings. The episode filmstrip shows five cards on desktop and a partial card on smaller screens. It uses episode stills or numbered placeholders, with selected and watched states visible alongside real progress. TV seasons restore their last selected episode. Anime sequels open their own Watch page. Other ways to watch, a short synopsis, and the original source follow the filmstrip. The stage and toolbar stay mounted when viewing preferences change.
- **My Shelf**: A connected walnut wall divides the collection into content-sized format compartments. Centered brass nameplates and corner fittings frame recessed, warmly lit interiors. Books show their actual covers beside angled spines and page edges. Compartments balance across rows and add tiers as books accumulate. Hover and keyboard focus gently turn the individual book without a popup. Selecting a book reveals its progress and actions directly below the bookcase. Only one selection is shown at a time. Activity filters, search, sorting and favorites organize the collection. Continue links use the existing player and reader bookmarks and preferences. Reduced motion preserves the resting book angle without movement.
- **Reading Room**: The reader centers proportionate pages at the chosen width. Manga defaults to paginated reading and manhwa to continuous scrolling. Theme, espresso, sepia, and paper surfaces keep controls legible. A compact navigation bar reveals on tap or keyboard and tucks away during vertical reading. Chapter selection includes search, source and supported language controls, and saved progress. Reading preferences include page fit, spacing and the progress bar. Chapter changes are explicit. Verified anime adaptations appear below the reading canvas.

## Do's and Don'ts

### Do:
- **Do** use semantic CSS variables (`--bg`, `--surface`, `--elevated`, `--scrim`, `--focus-ring`, `--shadow-*`) so Midnight Lamp, Warm Sepia, and Sunlit Paper stay consistent.
- **Do** build every modal on `Modal.tsx` and every notification on `useToast()`.
- **Do** apply `.pk-touch-target` (`44×44px` minimum on `@media (pointer: coarse)`) to icon buttons and compact controls.
- **Do** preserve `Newsreader` for display/story titles and `Plus Jakarta Sans` for UI copy at `>=12px`.

### Don't:
- **Don't** hardcode `#000`, `#fff`, `#110f0d`, or `zinc-*` classes in shared components or overlays.
- **Don't** introduce sub-`12px` UI text, native `<select>` elements, or hover-only actions without touch/keyboard equivalents.
- **Don't** add SaaS dashboard stat cards, decorative gradient blobs, or redundant section rails.

### Watch page screening room

The Watch page frames playback with walnut rails and restrained brass fittings. Desktop defaults to the beside-player episode list, with the below-player layout retained as a saved preference and used on smaller screens. Frames stay outside the video and disappear in cinema mode. The About panel uses theme-specific parchment tones. Verified reading continuations appear in a recessed walnut panel alongside About on wider screens and stack on smaller screens. Episode durations appear when provided by the metadata source.

Watch surfaces use the active theme's wood, text, border, and accent tokens. Sunlit Paper uses lighter wood and ivory panels. Playback controls retain their dark video overlay for legibility.
