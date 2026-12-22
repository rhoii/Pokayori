// Run from the repository root after npm install. The existing brand mark is
// the sole artwork source; no logo elements are redrawn.
import { readFileSync, writeFileSync } from 'node:fs';
import sharp from 'sharp';

const source = readFileSync(new URL('../../public/brand/pokayori-mark.png', import.meta.url));
const out = new URL('../src-tauri/icons/', import.meta.url);
const sizes = [16, 24, 32, 48, 64, 128, 256];

function dib(rgba, size) {
  const maskStride = Math.ceil(size / 32) * 4;
  const pixels = size * size * 4;
  const result = Buffer.alloc(40 + pixels + maskStride * size);
  result.writeUInt32LE(40, 0);
  result.writeInt32LE(size, 4);
  result.writeInt32LE(size * 2, 8);
  result.writeUInt16LE(1, 12);
  result.writeUInt16LE(32, 14);
  result.writeUInt32LE(pixels, 20);
  for (let y = 0; y < size; y++) {
    for (let x = 0; x < size; x++) {
      const src = (y * size + x) * 4;
      const dst = 40 + ((size - 1 - y) * size + x) * 4;
      result[dst] = rgba[src + 2];
      result[dst + 1] = rgba[src + 1];
      result[dst + 2] = rgba[src];
      result[dst + 3] = rgba[src + 3];
      if (rgba[src + 3] === 0) {
        result[40 + pixels + (size - 1 - y) * maskStride + (x >> 3)] |= 0x80 >> (x & 7);
      }
    }
  }
  return result;
}

const frames = [];
for (const size of sizes) {
  const resized = sharp(source).resize(size, size, { fit: 'contain', background: '#00000000' });
  if (size === 256) {
    frames.push(await resized.png().toBuffer());
  } else {
    const rgba = await resized.ensureAlpha().raw().toBuffer();
    frames.push(dib(rgba, size));
  }
}
const header = Buffer.alloc(6 + sizes.length * 16);
header.writeUInt16LE(1, 2);
header.writeUInt16LE(sizes.length, 4);
let offset = header.length;
for (let i = 0; i < sizes.length; i++) {
  const entry = 6 + i * 16;
  header[entry] = header[entry + 1] = sizes[i] === 256 ? 0 : sizes[i];
  header.writeUInt16LE(1, entry + 4);
  header.writeUInt16LE(32, entry + 6);
  header.writeUInt32LE(frames[i].length, entry + 8);
  header.writeUInt32LE(offset, entry + 12);
  offset += frames[i].length;
}
writeFileSync(new URL('icon.ico', out), Buffer.concat([header, ...frames]));
writeFileSync(new URL('icon.png', out), frames.at(-1));
