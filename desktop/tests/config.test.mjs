import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import test from 'node:test';

const read = path => readFileSync(new URL(path, import.meta.url));
const config = JSON.parse(read('../src-tauri/tauri.conf.json'));

test('desktop opens the HTTPS Pokayori site in a resizable window', () => {
  const window = config.app.windows[0];
  assert.equal(new URL(window.url).origin, 'https://pokayori.vercel.app');
  assert.equal(window.title, 'Pokayori');
  assert.equal(window.resizable, true);
  assert.ok(window.width >= window.minWidth && window.height >= window.minHeight);
});

test('remote content receives no native capabilities', () => {
  assert.deepEqual(config.app.security.capabilities, []);
});

test('Windows bundle has the branded icons and installer target', () => {
  assert.ok(config.bundle.targets.includes('nsis'));
  const ico = read('../src-tauri/icons/icon.ico');
  assert.equal(ico.readUInt32LE(0), 0x00010000);
  const sizes = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => ico[6 + i * 16] || 256);
  for (const size of [16, 32, 48, 256]) assert.ok(sizes.includes(size));
  assert.equal(config.bundle.windows.nsis.installerIcon, 'icons/icon.ico');
  assert.equal(read('../src-tauri/icons/icon.png').subarray(1, 4).toString(), 'PNG');
});
