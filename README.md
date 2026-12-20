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

## Playback and reading sources

Providers resolve content separately from the player and reader. Existing Watch choices include Yorozuya and Shinpachi. Movie and TV options vary by configuration and availability. The optional authorized HLS adapter appears when `AUTHORIZED_ANIME_HLS_FEED_URL` is configured. See [Authorized HLS configuration](AUTHORIZED_ANIME_HLS.md) for its request contract and limitations.

For licensed movie and TV streams, see [Authorized movie and TV playback](AUTHORIZED_MOVIE_TV.md).

Reading adapters are registered in `src/lib/manga/registry.ts`. Komga requires a configured server and credentials. Other adapters depend on external services and may change or fail. Use only sources you have permission to access and deliver to your audience. Metadata relationships do not establish streaming or reading rights.

The app has an HLS proxy at `/api/hls`. For deployments using it, set `STREAM_PROXY_ALLOWED_HOSTS` to approved CDN hostnames and review deployment logging and network egress controls. See `.env.example` for configuration options. The proxy does not provide content rights or resolve missing streams.

## Development

```bash
npm run typecheck
npx eslint src
npm test
```

Run focused tests with `npx vitest run <test-path>`. `npm run build` creates a production build and `npm run start` serves it. Use HTTPS for public deployments and configure environment variables in the host's server settings.

## Project guide

- `src/app/` contains routes and API handlers.
- `src/components/player/`, `reader/`, and `shelf/` contain the viewing, reading and library interfaces.
- `src/lib/streaming/` and `src/lib/manga/` contain provider contracts and resolution logic.
- `src/lib/store/` and `src/lib/media/` contain local state and playback helpers.
- [DESIGN.md](DESIGN.md) describes the visual system.
- [PRODUCT.md](PRODUCT.md) describes product scope and constraints.

## Data and licensing

Shelf backups can be exported and imported from My Shelf. Browser storage can be cleared by the browser or user, so keep a backup if needed. The code license is [MIT](LICENSE). See [DMCA.md](DMCA.md) for the instance operator's takedown process. Third-party media remains subject to its owners' rights.
