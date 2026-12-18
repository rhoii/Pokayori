import type { Config } from 'tailwindcss';

const config: Config = {
  content: [
    './src/pages/**/*.{js,ts,jsx,tsx,mdx}',
    './src/components/**/*.{js,ts,jsx,tsx,mdx}',
    './src/app/**/*.{js,ts,jsx,tsx,mdx}',
  ],
  theme: {
    extend: {
      borderColor: {
        DEFAULT: 'var(--border)',
      },
      colors: {
        bg: 'var(--bg)',
        surface: 'var(--surface)',
        elevated: 'var(--elevated)',
        border: 'var(--border)',
        'border-subtle': 'var(--border-subtle)',
        ink: 'var(--text-primary)',
        muted: 'var(--text-muted)',
        accent: 'var(--accent)',
        'accent-hover': 'var(--accent-hover)',
        'accent-ink': 'var(--accent-ink)',
        'accent-subtle': 'var(--accent-subtle)',
        sage: 'var(--sage)',
        rose: 'var(--rose)',
        warning: 'var(--warning)',
        scrim: 'var(--scrim)',
        'overlay-ink': 'var(--overlay-ink)',
        'overlay-muted': 'var(--overlay-muted)',
      },
      fontFamily: {
        display: ['var(--font-display)', 'Iowan Old Style', 'Palatino Linotype', 'Georgia', 'serif'],
        sans: ['var(--font-sans)', 'Segoe UI', 'system-ui', 'sans-serif'],
      },
      boxShadow: {
        cozy: 'var(--shadow-md)',
        'cozy-sm': 'var(--shadow-sm)',
        'pk-lg': 'var(--shadow-lg)',
        'pk-modal': 'var(--shadow-modal)',
      },
    },
  },
  plugins: [],
};

export default config;
