import type { Metadata } from 'next';
import { Newsreader, Plus_Jakarta_Sans } from 'next/font/google';
import './globals.css';
import { ThemeProvider } from '@/components/layout/ThemeProvider';
import { ShelfProvider } from '@/lib/store/shelfStore';
import { ToastProvider } from '@/components/ui/Toast';
import { AppShell } from '@/components/layout/AppShell';

const newsreader = Newsreader({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  style: ['normal', 'italic'],
  variable: '--font-display',
  display: 'swap',
});

const plusJakartaSans = Plus_Jakarta_Sans({
  subsets: ['latin'],
  weight: ['400', '500', '600', '700'],
  variable: '--font-sans',
  display: 'swap',
});

const SITE_URL = process.env.NEXT_PUBLIC_SITE_URL || 'http://localhost:3000';

export const metadata: Metadata = {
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
  icons: {
    icon: '/icon.svg',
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
      className={`${newsreader.variable} ${plusJakartaSans.variable}`}
      suppressHydrationWarning
    >
      <head>
        <script dangerouslySetInnerHTML={{ __html: THEME_INIT_SCRIPT }} />
      </head>
      <body className="font-sans antialiased">
        <ThemeProvider>
          <ToastProvider>
            <ShelfProvider>
              <AppShell>{children}</AppShell>
            </ShelfProvider>
          </ToastProvider>
        </ThemeProvider>
      </body>
    </html>
  );
}
