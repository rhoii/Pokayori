import type { MetadataRoute } from 'next';

export default function manifest(): MetadataRoute.Manifest {
  return {
    name: 'Pokayori',
    short_name: 'Pokayori',
    description: 'A cozy home for watching, reading and collecting stories.',
    start_url: '/',
    scope: '/',
    display: 'standalone',
    background_color: '#21130e',
    theme_color: '#21130e',
    icons: [
      { src: '/brand/pokayori-192.png', sizes: '192x192', type: 'image/png', purpose: 'any' },
      { src: '/brand/pokayori-512.png', sizes: '512x512', type: 'image/png', purpose: 'any' },
      { src: '/brand/pokayori-maskable.png', sizes: '512x512', type: 'image/png', purpose: 'maskable' },
    ],
  };
}
