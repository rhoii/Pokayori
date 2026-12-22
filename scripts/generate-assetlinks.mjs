import { mkdir, writeFile } from 'node:fs/promises';

const fingerprints = process.argv.slice(2).map(value => value.toUpperCase());
if (!fingerprints.length || fingerprints.some(value => !/^(?:[0-9A-F]{2}:){31}[0-9A-F]{2}$/.test(value))) {
  console.error('Usage: node scripts/generate-assetlinks.mjs SHA256_FINGERPRINT [ANOTHER_FINGERPRINT]');
  process.exit(1);
}

await mkdir('public/.well-known', { recursive: true });
await writeFile('public/.well-known/assetlinks.json', JSON.stringify([{
  relation: ['delegate_permission/common.handle_all_urls'],
  target: {
    namespace: 'android_app',
    package_name: 'app.pokayori.mobile',
    sha256_cert_fingerprints: [...new Set(fingerprints)],
  },
}], null, 2) + '\n');
console.log('Wrote public/.well-known/assetlinks.json. Deploy it to the app origin.');
