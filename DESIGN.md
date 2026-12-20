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
    fontFamily: "Crimson Pro, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif"
    fontSize: "2rem"
    fontWeight: 600
    lineHeight: 1.18
    letterSpacing: "-0.02em"
  headline:
    fontFamily: "Crimson Pro, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif"
    fontSize: "1.5rem"
    fontWeight: 600
    lineHeight: 1.25
    letterSpacing: "-0.015em"
  title:
    fontFamily: "Crimson Pro, 'Iowan Old Style', 'Palatino Linotype', Georgia, serif"
    fontSize: "1.0625rem"
    fontWeight: 500
    lineHeight: 1.35
    letterSpacing: "-0.005em"
  body:
    fontFamily: "'DM Sans', 'Segoe UI', system-ui, -apple-system, sans-serif"
    fontSize: "0.875rem"
    fontWeight: 400
    lineHeight: 1.55
    letterSpacing: "0em"
  label:
    fontFamily: "'DM Sans', 'Segoe UI', system-ui, -apple-system, sans-serif"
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

# Pokayori design system

## Midnight Bookshop

The interface draws on a quiet bookstore and screening room. Story artwork leads, with warm materials used selectively around playback, reading and the personal library. Keep interface language short and useful.

## Themes

The active theme is applied through the document's data-theme attribute and CSS variables in src/app/globals.css.

- Midnight Lamp uses espresso surfaces, cream text and muted amber.
- Warm Sepia uses warm brown surfaces and parchment text.
- Sunlit Paper uses ivory surfaces, dark ink and lighter wood.

Use semantic variables such as --bg, --surface, --elevated, --border, --text-primary, --text-muted, --accent and --focus-ring. Use the shelf wood tokens for theme-aware wood framing. Keep video controls readable over video in every theme. Artwork should retain its original colors.

## Typography and spacing

Use Crimson Pro 600 for the wordmark, page titles and section headings, and 500 for story titles. Use DM Sans 400 for descriptions and 500 for controls, navigation and metadata. Keep metadata readable and give controls room to wrap on small screens. Prefer the shared page container and consistent gutters.

## Story Details

The hero pairs a framed portrait cover with a backdrop when available, story metadata, synopsis and primary actions. Keep shelf and favorite controls accessible. Related titles, verified cross-media links and the wooden recommendation shelf follow the hero. Preserve cover proportions and use a graceful fallback for missing artwork.

## Watch

Keep the video unobstructed. Walnut framing and brass accents sit outside the playback area. Episode browsing supports beside-player and below-player layouts, with the list below the player on narrow screens. Show real thumbnails when available and use a themed placeholder otherwise.

Keep source, audio, quality, subtitles and playback preferences available when supported. Cinema mode expands the viewing area. Dim lights darkens the surroundings. About and verified reading continuations use theme-aware surfaces. Do not guess chapter mappings.

## Reading Room

Center pages at the selected width and preserve image proportions. Support paginated reading and continuous vertical reading. Keep chapter navigation and settings accessible in the reader toolbar. Chapter changes are explicit. Place verified anime adaptations outside the reading canvas.

## My Shelf

Group saved stories into content-sized walnut compartments by format. Use real covers, angled spines, restrained brass nameplates and subtle book movement. Keep empty categories hidden.

Continue cards show actual unfinished progress with stable material colors. Status tabs, search, sorting, format and favorites remain available above the bookcase.

Selecting a book opens one compact preview beside it. Keep the cover visible, position the preview within the viewport and use a bottom sheet on mobile. Include the title, format, year when available, synopsis, progress and relevant actions. Close with Escape, the close button or outside interaction. Avoid a separate details panel below the bookcase.

## Interaction and accessibility

Use the shared buttons, selects and toast system where appropriate. Provide visible focus, keyboard access and touch alternatives for hover interactions. Respect reduced motion. Restore focus to the selected book when dismissing its preview with Escape or the close button.

## Implementation references

- src/app/globals.css holds theme and material styles.
- src/components/player/ contains Watch and playback controls.
- src/components/reader/ contains the Reading Room.
- src/components/shelf/ contains the bookcase, Continue cards and selection preview.
- src/components/story/ contains Story Details and recommendations.
