# Authorized movie and TV playback

The optional **Authorized HLS** server appears for movie and TV titles with a TMDB ID when the server has both settings below. Sadaharu remains the default. Anime playback is unaffected.

Set `AUTHORIZED_MOVIE_TV_FEED_URL` to your licensed resolver's HTTPS endpoint and `AUTHORIZED_MOVIE_TV_STREAM_HOSTS` to a comma-separated list of exact CDN hostnames. Optionally set `AUTHORIZED_MOVIE_TV_FEED_TOKEN` for bearer authentication. Keep these values on the server.

The resolver receives a JSON POST containing either `{"type":"movie","id":123}` or `{"type":"tv","id":123,"season":2,"episode":3}`. Return the exact identity and available streams, for example

```json
{
  "identity": {"type":"tv","id":123,"season":2,"episode":3},
  "sources": [
    {"url":"https://media.example.org/master.m3u8","type":"hls","label":"Main","expiresAt":1893456000000}
  ],
  "subtitles": [
    {"url":"https://media.example.org/en.vtt","label":"English","default":true}
  ]
}
```

URLs must use HTTPS on an approved host. Sources can also use `mp4`. Subtitles must be WebVTT. Serve media, HLS segments and subtitles with browser-compatible CORS headers. Use master playlists for quality selection. `expiresAt` is Unix time in milliseconds. Successful responses with known expiry are cached for at most 60 seconds, stopping five seconds before expiry. Unknown expirations are not cached. The resolver has an eight-second deadline.

Provide only streams you are authorized to distribute. This integration does not extract streams, bypass access controls or proxy CDN requests. CDN URLs are necessarily visible to the viewer. Failed resolution offers retry and a manual switch to Sadaharu.

## Reference review

- [BingeBangTV](https://github.com/ihpolash/BingeBangTV) describes an Electron app using the site's player ticket and hidden browser. No license was declared in the repository metadata or package. No extraction code was copied. Pokayori's existing [BingeAPI embed](https://bingeapi.com/docs/) remains separate.
- [FMHY WebStreamr](https://github.com/RisPNG/fmhywebstremio) is MIT-licensed and discovers website extractors. Its code license does not establish rights to the underlying streams. No extractors were enabled.
- [P-Stream](https://github.com/p-stream/p-stream) is MIT-licensed and archived. Its provider and fetcher separation informed the optional resolver boundary. No code was copied.
- [ThugTV](https://embed.thugtv.cc/docs) documents iframe playback, player events, commands and URL options. Its page shows ads enabled. It is not a direct HLS feed, and is not integrated into the native player. Embedding would require a separate permitted integration.
