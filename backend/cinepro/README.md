# CinePro Core Backend Service

This directory configures [CinePro Core](https://github.com/cinepro-org/core) (OMSS v1) as a separate self-hosted backend service for Pokayori's Movies & TV Series ArtPlayer + HLS.js player.

## 1. Run with Docker (Recommended)

```bash
cd backend/cinepro
cp .env.example .env
# Edit .env and set TMDB_API_KEY
docker compose up -d
```

Verify health:
```bash
curl http://127.0.0.1:4000/
```

## 2. Run Locally with Node.js (No Docker)

```bash
git clone https://github.com/cinepro-org/core.git cinepro-local
cd cinepro-local
npm install
cp ../backend/cinepro/.env.example .env
# Set TMDB_API_KEY and PORT=4000 in .env
npx tsx src/server.ts
```

## 3. Connect Pokayori Frontend

In `d:\Pokayori\.env.local`:
```env
CINEPRO_API_URL=http://127.0.0.1:4000
```

Pokayori's server-side API route (`/api/cinepro`) communicates with CinePro Core over this URL so your TMDB key and backend URL stay on the server.
