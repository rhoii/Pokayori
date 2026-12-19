# Authorized anime HLS feed

No official, licensed HiAnime integration was identified. The legacy `hianime` route is disabled. Do not configure scraping or access-control bypass services. Use this adapter only with a feed you have permission to use and distribute to your viewers.

Set `AUTHORIZED_ANIME_HLS_FEED_URL` to your trusted HTTPS resolver endpoint on the server. Optionally set `AUTHORIZED_ANIME_HLS_FEED_TOKEN` for bearer authentication. The source appears in Watch when configured. Existing sources remain available. The configurable source is selected manually.

The endpoint receives a JSON POST with `anilistId` and/or `malId`, `season`, and `episode`. IDs identify an individual anime entry. Watch uses season 1 and the selected entry's local episode number, including when that entry is a sequel. The feed must resolve that entry ID exactly and echo all supplied IDs and numbers in `identity`. The adapter rejects mismatches. Other callers of the provider manager can supply a different explicit season.

Example response shape (URLs are illustrative):

```json
{
  "identity": { "anilistId": 123, "malId": 456, "season": 1, "episode": 3 },
  "sources": [
    { "url": "https://cdn.example/stream.m3u8", "audio": "sub", "quality": "Auto", "isMasterPlaylist": true },
    { "url": "https://cdn.example/dub.m3u8", "audio": "dub", "quality": "720p" }
  ],
  "subtitles": [
    { "url": "https://cdn.example/en.vtt", "label": "English", "language": "en", "format": "vtt" }
  ]
}
```

Return browser-accessible HTTPS HLS and WebVTT URLs with appropriate CORS headers. Watch currently exposes WebVTT tracks, and HLS.js exposes variants in master playlists. No proxy, credential forwarding to media hosts, or DRM bypass is provided. Use `expiresAt` in epoch milliseconds for short-lived streams. The bearer token is sent only to the configured resolver. Return a non-2xx response when unavailable. The resolver is responsible for licensing, entitlement, region restrictions and accurate ID mapping.
