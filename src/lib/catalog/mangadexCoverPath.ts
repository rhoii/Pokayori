const UUID = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i;
const FILE = /^[a-z0-9_-]{1,128}\.(?:jpe?g|png|webp)$/i;

export function mangaDexCoverPath(id: string, file: string): string | null {
  return UUID.test(id) && FILE.test(file)
    ? '/api/covers/mangadex/' + encodeURIComponent(id) + '/' + encodeURIComponent(file)
    : null;
}

export function mangaDexCoverUpstream(id: string, file: string): string | null {
  return mangaDexCoverPath(id, file)
    ? 'https://uploads.mangadex.org/covers/' + id + '/' + file + '.512.jpg'
    : null;
}
