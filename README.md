![Pokayori, a cozy home for stories](docs/bookshop-banner.svg)

[![Visit Pokayori](docs/nav-visit.svg)](https://pokayori.vercel.app/)
[![Inside Pokayori](docs/nav-inside.svg)](#inside-pokayori)
[![Architecture](docs/nav-architecture.svg)](#architecture)
[![Getting started](docs/nav-start.svg)](#getting-started)

## Inside Pokayori

Pokayori brings movies, TV, anime, donghua, manga and manhwa into a local-first library. The Midnight Bookshop design pairs warm wood and brass with Crimson Pro headings and DM Sans controls.

![Pokayori Home](docs/screenshots/home.png)

### Browse, watch and read

- **Explore** stories by format and search the catalog.
- **Story Details** brings together synopses, recommendations and verified cross-media links.
- **Watch** supports season and episode navigation, resume and available playback preferences.
- **Reading Room** offers vertical and paginated reading with chapter navigation and saved position.
- **My Shelf** keeps favorites, statuses and progress in a wooden bookcase. Shelf backups can be imported and exported.
- **Themes** include Midnight Lamp, Warm Sepia and Sunlit Paper.

<details>
<summary><img src="docs/nav-views.svg" alt="More views from the bookshop" /></summary>

Screenshots use a sample shelf.

**Explore**

![Explore](docs/screenshots/explore.png)

**Story Details**

![Story Details](docs/screenshots/story-details.png)

**My Shelf**

![My Shelf](docs/screenshots/my-shelf.png)

**Book preview**

![Book preview](docs/screenshots/shelf-preview.png)

**Cross-media continuation**

![Cross-media continuation](docs/screenshots/cross-media.png)

</details>

## Getting started

Requirements: Node.js 22.5 or newer and npm.

```bash
git clone https://github.com/rhoii/Pokayori.git
cd Pokayori
npm install
Copy-Item .env.example .env.local
npm run dev
```

On macOS or Linux, use `cp .env.example .env.local` to copy the environment file. Open [localhost:3000](http://localhost:3000). Set `TMDB_API_KEY` or `TMDB_ACCESS_TOKEN` in `.env.local` for live TMDB metadata. Keep credentials server-side.

## Architecture

![Pokayori architecture showing the browser, local library and server routes](docs/architecture.svg)

The interface stores shelf data and preferences locally. Next.js routes handle catalog and media requests through shared library modules.

## Folder structure

| Area | Where to look |
| --- | --- |
| Pages and endpoints | `src/app/` |
| Player, reader and shelf UI | `src/components/` |
| Catalog, media and storage logic | `src/lib/` |
| Shared hooks and types | `src/hooks/` · `src/types/` |
| Catalog seed data | `src/data/` |
| Artwork and documentation | `public/` · `docs/` |
| Development tools | `scripts/` |

<details>
<summary>Browse the directory tree</summary>

```text
Pokayori/
├── src/
│   ├── app/            # Pages and API routes
│   │   ├── explore/
│   │   ├── shelf/
│   │   ├── story/
│   │   └── watch/
│   ├── components/     # Interface
│   │   ├── player/
│   │   ├── reader/
│   │   ├── shelf/
│   │   └── story/
│   ├── lib/            # Application logic
│   │   ├── catalog/
│   │   ├── manga/
│   │   ├── media/
│   │   ├── store/
│   │   └── streaming/
│   ├── data/
│   ├── hooks/
│   └── types/
├── public/             # Static assets
├── scripts/            # Development tools
└── docs/               # Diagrams and screenshots
```

</details>

## Development

```bash
npm run typecheck
npx eslint src
npm test
```

Use `npm run build` to create a production build and `npm run start` to serve it.

## Documentation

- [Design](DESIGN.md) — Visual system and themes
- [Product scope](PRODUCT.md) — Features and constraints
- [Takedown requests](DMCA.md) — Instance operator process

## License

The code is [MIT licensed](LICENSE). Third-party media remains subject to its owners' rights.
