import type { Metadata, Viewport } from 'next';
import { Crimson_Pro, DM_Sans } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/layout/ThemeProvider';
import { ShelfProvider } from '@/lib/store/shelfStore';
import { ProgressSync } from '@/components/storage/ProgressSync';
import { ToastProvider } from '@/components/ui/Toast';
import { AppShell } from '@/components/layout/AppShell';

const crimsonPro = Crimson_Pro({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-crimson-pro',
  display: 'swap',
});

const dmSans = DM_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-dm-sans',
  display: 'swap',
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const viewport: Viewport = { width: 'device-width', initialScale: 1, viewportFit: 'cover' };

export const metadata: Metadata = {
  applicationName: 'Pokayori',
  appleWebApp: { capable: true, title: 'Pokayori', statusBarStyle: 'black-translucent' },
  metadataBase: new URL(SITE_URL),
  title: {
    default: 'Pokayori — Your Cozy Corner for Movies, Anime, Manga & Manhwa',
    template: '%s · Pokayori',
  },
  description:
    'A warm, cozy day made for stories. Discover, bridge, and track Movies, Anime, Manga, and Manhwa under one calm roof.',
  openGraph: {
    type: 'website',
    siteName: 'Pokayori',
    title: 'Pokayori — Your Cozy Corner for Movies, Anime, Manga & Manhwa',
    description:
      'Discover, watch, read, and track Movies, TV Series, Anime, Manga, and Manhwa under one warm roof.',
  },
  twitter: {
    card: 'summary_large_image',
    title: 'Pokayori',
    description:
      'Discover, watch, read, and track Movies, TV Series, Anime, Manga, and Manhwa under one warm roof.',
  },
};

const THEME_INIT_SCRIPT = `
(function() {
  try {
    var t = localStorage.getItem('pokayori_theme');
    if (t === 'midnight-lamp' || t === 'warm-sepia' || t === 'sunlit-paper') {
      document.documentElement.setAttribute('data-theme', t);
    } else {
      document.documentElement.setAttribute('data-theme', 'midnight-lamp');
    }
  } catch (e) {
    document.documentElement.setAttribute('data-theme', 'midnight-lamp');
  }
})();
`;

export default function RootLayout({ children }: { children: React.ReactNode }) {
  return (
    <html
      lang="en"
      data-theme="midnight-lamp"
      className={`${crimsonPro.variable} ${dmSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          <ToastProvider>
            <ShelfProvider>
              <ProgressSync><AppShell>{children}</AppShell></ProgressSync>
            </ShelfProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
