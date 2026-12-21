import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const config = JSON.parse(readFileSync(new URL('../src-tauri/tauri.conf.json', import.meta.url)));
const origin = new URL(config.app.windows[0].url).origin;
async function request(path) {
  const response = await fetch(new URL(path, origin), { signal: AbortSignal.timeout(60000) });
  assert.ok(response.ok, path + ' returned HTTP ' + response.status);
  return response;
}

for (const path of ['/', '/explore', '/shelf', '/settings']) {
  await request(path);
  console.log('Route OK', path);
}
for (const media of ['movie', 'tv', 'anime', 'donghua', 'manga', 'manhwa']) {
  const data = await (await request('/api/catalog?media=' + media + '&page=1&perPage=10')).json();
  // Donghua is a catalog category represented by anime stories in storage.
  const story = data.items?.find(item => item.mediaType === (media === 'donghua' ? 'anime' : media));
  assert.ok(story?.id, 'No matching catalog item for ' + media);
  const details = await (await request('/api/story/' + encodeURIComponent(story.id))).json();
  assert.equal(details.story?.id, story.id);
  await request('/story/' + encodeURIComponent(story.id) + '?open=1');
  console.log('Catalog and story routes OK', media);
}
console.log('HTTP checks only. Playback, reader images and local storage require a desktop session.');
