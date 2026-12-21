# Pokayori

Pokayori is a local-first story discovery, watching, reading, and tracking app. Its Midnight Bookshop interface brings movies, TV, anime, donghua, manga, and manhwa into one library.

## Features

- **Home and Explore** offer curated collections, search, and format filters using catalog metadata from AniList and TMDB.
- **Story Details** brings together artwork, synopsis, metadata, related titles, recommendations, and verified cross-media links where available.
- **Watch** supports episode navigation, season selection, playback preferences, progress, subtitles and quality options when supplied by the source. The episode list can sit beside or below the player.
- **Reading Room** supports paginated and vertical reading, chapter search, source selection, reading preferences, and saved position. Availability depends on the configured source.
- **My Shelf** stores stories, statuses, favorites, ratings and progress in the browser. The wooden bookcase groups stories by format. Select a book for a compact preview with resume and shelf actions. Continue cards link back to unfinished stories.
- **Themes** include Midnight Lamp, Warm Sepia, and Sunlit Paper. Preferences are saved locally.

## Screenshots

Captured from the current app in December 2026. My Shelf uses an isolated sample library.

### Home

![Pokayori Home](docs/screenshots/home.png)

### Explore

![Pokayori Explore](docs/screenshots/explore.png)

### Story Details

![Story Details](docs/screenshots/story-details.png)

### Cross-media continuation

![Cross-media continuation](docs/screenshots/cross-media.png)

### My Shelf

![My Shelf](docs/screenshots/my-shelf.png)

### Book preview

![Book preview](docs/screenshots/shelf-preview.png)

## Getting started

Use Node.js 22.5 or newer and npm.

```bash
npm install
```

Copy `.env.example` to `.env.local`. Set `TMDB_API_KEY` or `TMDB_ACCESS_TOKEN` for live TMDB metadata. AniList metadata does not require a key for the existing public queries. Keep credentials server-side and never commit `.env.local`.

```bash
npm run dev
```

Open [localhost:3000](http://localhost:3000). Some external metadata and playback sources may be unavailable or require configuration.

## Development

```bash
npm run typecheck
npx eslint src
npm test
```

Run focused tests with `npx vitest run <test-path>`. `npm run build` creates a production build and `npm run start` serves it. Use HTTPS for public deployments and configure environment variables in the host's server settings.

## Design

Pokayori uses a Midnight Bookshop theme with warm gold accents, walnut shelves and readable typography. Crimson Pro is used for headings and DM Sans for controls and body text. Choose Midnight Lamp, Warm Sepia or Sunlit Paper in settings. See [DESIGN.md](DESIGN.md) for details.

## Architecture

Pokayori uses Next.js and React for the interface and server routes. Pages use shared components for browsing, watching and reading. API routes and library modules handle catalog data and media integrations. Shelf and progress preferences are stored in the browser.

## Folder structure

```text
src/
  app/          # Pages and API routes
  components/   # Shared UI, player, reader and shelf
  data/         # Curated catalog data
  hooks/        # React hooks
  lib/          # Catalog, media and storage logic
  types/        # TypeScript types
public/         # Static assets
scripts/        # Development utilities
docs/           # Documentation assets
```

See [PRODUCT.md](PRODUCT.md) for product scope.

## Data and licensing

Shelf backups can be exported and imported from My Shelf. Browser storage can be cleared by the browser or user, so keep a backup if needed. The code license is [MIT](LICENSE). See [DMCA.md](DMCA.md) for the instance operator's takedown process. Third-party media remains subject to its owners' rights.
