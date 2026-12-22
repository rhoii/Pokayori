import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';

const executable = process.argv[2];
if (!executable) throw new Error('Pass the Windows executable path.');
const pe = readFileSync(executable);
assert.equal(pe.toString('ascii', 0, 2), 'MZ');
const nt = pe.readUInt32LE(0x3c);
assert.equal(pe.toString('ascii', nt, nt + 4), 'PE\0\0');
const sectionCount = pe.readUInt16LE(nt + 6);
const optionalSize = pe.readUInt16LE(nt + 20);
const optional = nt + 24;
const magic = pe.readUInt16LE(optional);
assert.ok(magic === 0x10b || magic === 0x20b);
const resourceRva = pe.readUInt32LE(optional + (magic === 0x20b ? 112 : 96) + 16);
const sections = optional + optionalSize;
function fileOffset(rva) {
  for (let i = 0; i < sectionCount; i++) {
    const s = sections + i * 40;
    const start = pe.readUInt32LE(s + 12);
    const length = Math.max(pe.readUInt32LE(s + 8), pe.readUInt32LE(s + 16));
    if (rva >= start && rva < start + length) return pe.readUInt32LE(s + 20) + rva - start;
  }
  throw new Error('Resource RVA outside PE sections');
}
assert.ok(resourceRva, 'No PE resource directory');
const base = fileOffset(resourceRva);
function entries(relative) {
  const pos = base + relative;
  const count = pe.readUInt16LE(pos + 12) + pe.readUInt16LE(pos + 14);
  return Array.from({ length: count }, (_, i) => {
    const entry = pos + 16 + i * 8;
    return { id: pe.readUInt32LE(entry), offset: pe.readUInt32LE(entry + 4) };
  });
}
function resource(type) {
  const root = entries(0).find(e => e.id === type);
  assert.ok(root && (root.offset & 0x80000000), 'Missing resource type ' + type);
  return entries(root.offset & 0x7fffffff).map(item => {
    assert.ok(item.offset & 0x80000000);
    const lang = entries(item.offset & 0x7fffffff)[0];
    assert.ok(lang && !(lang.offset & 0x80000000));
    const data = base + lang.offset;
    const start = fileOffset(pe.readUInt32LE(data));
    return { id: item.id, data: pe.subarray(start, start + pe.readUInt32LE(data + 4)) };
  });
}
const icons = resource(3);
const groups = resource(14);
const ico = readFileSync(new URL('../src-tauri/icons/icon.ico', import.meta.url));
const expected = Array.from({ length: ico.readUInt16LE(4) }, (_, i) => {
  const e = 6 + i * 16;
  const offset = ico.readUInt32LE(e + 12);
  return { size: ico[e] || 256, data: ico.subarray(offset, offset + ico.readUInt32LE(e + 8)) };
});
const actual = groups.map(group => {
  const count = group.data.readUInt16LE(4);
  return Array.from({ length: count }, (_, i) => {
    const e = 6 + i * 14;
    const id = group.data.readUInt16LE(e + 12);
    const icon = icons.find(item => item.id === id);
    return { size: group.data[e] || 256, matchesSource: !!icon && expected.some(
      frame => frame.size === (group.data[e] || 256) && frame.data.equals(icon.data)
    ) };
  });
});
console.log('Embedded icon groups:', JSON.stringify(actual));
assert.ok(actual.some(group => expected.every(frame =>
  group.some(icon => icon.size === frame.size && icon.matchesSource)
)), 'Executable does not contain every source ICO frame');
