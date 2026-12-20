'use client';

import React, { useEffect, useRef, useState } from 'react';
import {
  Accessibility,
  BookOpen,
  Check,
  Database,
  Download,
  History,
  Palette,
  Play,
  RotateCcw,
  Upload,
  X,
} from 'lucide-react';
import { COZY_THEMES, isValidTheme, useTheme, type CozyTheme } from '@/components/layout/ThemeProvider';
import { Button } from '@/components/ui/Button';
import { useToast } from '@/components/ui/Toast';
import {
  DEFAULT_PLAYER_PREFS,
  loadPlayerPrefs,
  resetPlayerPrefs,
  savePlayerPrefs,
  type PlayerPreferences,
} from '@/lib/media/playerPrefs';
import {
  DEFAULT_READER_PREFS,
  loadReaderPrefs,
  resetReaderPrefs,
  saveReaderPrefs,
  type ReaderMode,
  type ReaderPrefs,
  type ReaderWidth,
  type ReadingDirection,
} from '@/lib/manga/readerPrefs';
import {
  clearDismissedRecommendations,
  clearViewHistory,
  getDismissedIds,
  getFavoriteIds,
  getViewHistory,
  replaceFavoriteIds,
} from '@/lib/store/personalization';
import { useShelf } from '@/lib/store/shelfStore';

type SettingsTab = 'appearance' | 'playback' | 'reading' | 'library' | 'accessibility' | 'data';

const THEME_SWATCHES: Record<CozyTheme, { bg: string; surface: string; border: string; accent: string; ink: string }> = {
  'midnight-lamp': { bg: '#110f0d', surface: '#1a1714', border: '#2e2823', accent: '#e59a52', ink: '#f2ebe1' },
  'warm-sepia': { bg: '#1d1712', surface: '#271f18', border: '#413429', accent: '#e5a45b', ink: '#f4e8d6' },
  'sunlit-paper': { bg: '#f8f3ea', surface: '#efe7da', border: '#d2c2ac', accent: '#b85d19', ink: '#1f1914' },
};

const TABS: { id: SettingsTab; label: string; icon: React.ComponentType<{ className?: string }> }[] = [
  { id: 'appearance', label: 'Appearance', icon: Palette },
  { id: 'playback', label: 'Playback', icon: Play },
  { id: 'reading', label: 'Reading', icon: BookOpen },
  { id: 'library', label: 'Library & History', icon: History },
  { id: 'accessibility', label: 'Accessibility', icon: Accessibility },
  { id: 'data', label: 'Data Management', icon: Database },
];

const SPEED_OPTIONS = [0.5, 0.75, 1, 1.25, 1.5, 2] as const;
const SKIP_OPTIONS = [5, 10, 15, 30] as const;

function SwitchRow({
  id,
  label,
  hint,
  checked,
  onChange,
}: {
  id: string;
  label: string;
  hint: string;
  checked: boolean;
  onChange: (next: boolean) => void;
}) {
  return (
    <div className="flex min-h-[48px] items-center justify-between gap-4 py-2">
      <div className="min-w-0">
        <label htmlFor={id} className="block cursor-pointer text-sm font-medium text-ink">
          {label}
        </label>
        <p className="text-xs text-muted">{hint}</p>
      </div>
      <button
        id={id}
        type="button"
        role="switch"
        aria-checked={checked}
        onClick={() => onChange(!checked)}
        className={`relative inline-flex h-5 w-10 shrink-0 items-center rounded-full border transition-colors duration-150 ${
          checked ? 'border-accent bg-accent' : 'border-border bg-bg'
        }`}
      >
        <span
          className={`inline-block h-3.5 w-3.5 rounded-full transition-transform duration-150 ${
            checked ? 'translate-x-5 bg-accent-ink' : 'translate-x-0.5 bg-muted'
          }`}
        />
      </button>
    </div>
  );
}

export function SettingsClient({ onClose }: { onClose?: () => void } = {}) {
  const { theme, setTheme, mounted: themeMounted } = useTheme();
  const { entries, exportShelfJson, importShelfJson } = useShelf();
  const { showToast } = useToast();

  const [tab, setTab] = useState<SettingsTab>('appearance');
  const [prefs, setPrefs] = useState<PlayerPreferences>(DEFAULT_PLAYER_PREFS);
  const [readerPrefs, setReaderPrefs] = useState<ReaderPrefs>(DEFAULT_READER_PREFS);
  const [historyCount, setHistoryCount] = useState(0);
  const [favoritesCount, setFavoritesCount] = useState(0);
  const [dismissedCount, setDismissedCount] = useState(0);

  const [savedNotice, setSavedNotice] = useState(false);
  const [confirmReset, setConfirmReset] = useState(false);
  const [backupMessage, setBackupMessage] = useState<{ kind: 'ok' | 'error'; text: string } | null>(null);

  const savedTimerRef = useRef<ReturnType<typeof setTimeout> | undefined>(undefined);
  const importInputRef = useRef<HTMLInputElement>(null);

  useEffect(() => {
    setPrefs(loadPlayerPrefs());
    setReaderPrefs(loadReaderPrefs());
    setHistoryCount(getViewHistory().length);
    setFavoritesCount(getFavoriteIds().size);
    setDismissedCount(getDismissedIds().size);
    return () => clearTimeout(savedTimerRef.current);
  }, []);

  const flashSaved = () => {
    setSavedNotice(true);
    clearTimeout(savedTimerRef.current);
    savedTimerRef.current = setTimeout(() => setSavedNotice(false), 1600);
  };

  const updatePrefs = (patch: Partial<PlayerPreferences>) => {
    setPrefs(savePlayerPrefs(patch));
    flashSaved();
  };

  const updateSubStyle = (patch: Partial<PlayerPreferences['subStyle']>) => {
    setPrefs(savePlayerPrefs({ subStyle: { ...prefs.subStyle, ...patch } }));
    flashSaved();
  };

  const updateReaderPrefs = (patch: Partial<ReaderPrefs>) => {
    setReaderPrefs(saveReaderPrefs(patch));
    flashSaved();
  };

  const handleExportFullBackup = () => {
    const shelfPayload = JSON.parse(exportShelfJson());
    const fullBackup = {
      app: 'pokayori',
      version: 1,
      exportedAt: new Date().toISOString(),
      theme,
      playerPrefs: prefs,
      readerPrefs,
      readerWidth: readerPrefs.width,
      favorites: Array.from(getFavoriteIds()),
      shelf: shelfPayload,
    };
    const blob = new Blob([JSON.stringify(fullBackup, null, 2)], { type: 'application/json' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `pokayori-backup-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(url);
    setBackupMessage({ kind: 'ok', text: 'Full backup downloaded.' });
    showToast({ message: 'Full backup downloaded.', tone: 'success' });
  };

  const handleImportBackup = async (e: React.ChangeEvent<HTMLInputElement>) => {
    setBackupMessage(null);
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;

    try {
      const text = await file.text();
      const parsed = JSON.parse(text) as Record<string, unknown>;
      if (!parsed || typeof parsed !== 'object') {
        setBackupMessage({ kind: 'error', text: 'Invalid backup file format.' });
        return;
      }

      if (parsed.shelf && typeof parsed.shelf === 'object') {
        const shelfRes = importShelfJson(JSON.stringify(parsed.shelf));
        if (!shelfRes.ok) {
          setBackupMessage({ kind: 'error', text: shelfRes.error || 'Invalid shelf data in backup.' });
          return;
        }
        if (isValidTheme(parsed.theme)) setTheme(parsed.theme);
        if (parsed.playerPrefs && typeof parsed.playerPrefs === 'object') {
          setPrefs(savePlayerPrefs(parsed.playerPrefs as Partial<PlayerPreferences>));
        }
        if (parsed.readerPrefs && typeof parsed.readerPrefs === 'object') {
          setReaderPrefs(saveReaderPrefs(parsed.readerPrefs as Partial<ReaderPrefs>));
        } else if (
          parsed.readerWidth === 'compact' ||
          parsed.readerWidth === 'standard' ||
          parsed.readerWidth === 'wide' ||
          parsed.readerWidth === 'full'
        ) {
          setReaderPrefs(saveReaderPrefs({ width: parsed.readerWidth }));
        }
        if (Array.isArray(parsed.favorites)) {
          setFavoritesCount(
            replaceFavoriteIds(parsed.favorites.filter((id): id is string => typeof id === 'string')).size
          );
        }
        const okMsg = `Restored ${shelfRes.count ?? 0} shelf entries & preferences.`;
        setBackupMessage({ kind: 'ok', text: okMsg });
        showToast({ message: okMsg, tone: 'success' });
        return;
      }

      const shelfOnly = importShelfJson(text);
      if (!shelfOnly.ok) {
        setBackupMessage({ kind: 'error', text: shelfOnly.error || 'Could not validate backup JSON.' });
        return;
      }
      const okMsg = `Imported ${shelfOnly.count ?? 0} shelf entries.`;
      setBackupMessage({ kind: 'ok', text: okMsg });
      showToast({ message: okMsg, tone: 'success' });
    } catch {
      setBackupMessage({ kind: 'error', text: 'Please choose a valid JSON backup file.' });
    }
  };

  const handleConfirmReset = () => {
    setPrefs(resetPlayerPrefs());
    setReaderPrefs(resetReaderPrefs());
    setTheme('midnight-lamp');
    setConfirmReset(false);
    const msg = 'Preferences reset. Your shelf and favorites stayed safe.';
    setBackupMessage({ kind: 'ok', text: msg });
    showToast({ message: msg, tone: 'success' });
  };

  const activeTheme = themeMounted ? theme : 'midnight-lamp';

  return (
    <div className="relative overflow-hidden rounded-3xl border border-border bg-surface shadow-[0_28px_80px_rgba(0,0,0,0.7)]">
      {/* Subtle warm brass top hairline */}
      <span
        aria-hidden="true"
        className="pointer-events-none absolute inset-x-10 top-0 h-px bg-gradient-to-r from-transparent via-accent/70 to-transparent"
      />

      {/* Top Studio Header */}
      <div className="flex items-center justify-between gap-3 border-b border-border px-5 py-4 sm:px-6">
        <div className="flex items-baseline gap-3">
          <h2 className="font-display text-xl font-semibold tracking-tight text-ink">
            Settings
          </h2>
          <div role="status" aria-live="polite" className="min-w-[60px]">
            {savedNotice && (
              <span className="animate-pk-pop inline-flex items-center gap-1 text-[11px] font-medium text-accent">
                <Check className="h-3 w-3" aria-hidden="true" />
                Saved
              </span>
            )}
          </div>
        </div>
        {onClose && (
          <button
            type="button"
            onClick={onClose}
            aria-label="Close settings"
            className="flex h-8 w-8 items-center justify-center rounded-xl border border-border bg-bg text-muted transition-all duration-150 hover:border-accent hover:text-ink active:scale-90"
          >
            <X className="h-4 w-4" aria-hidden="true" />
          </button>
        )}
      </div>

      {/* Mobile horizontal tab strip */}
      <div
        role="tablist"
        aria-label="Settings categories"
        className="no-scrollbar flex gap-1 overflow-x-auto border-b border-border bg-bg px-3 py-2 sm:hidden"
      >
        {TABS.map(({ id, label, icon: Icon }) => {
          const active = tab === id;
          return (
            <button
              key={id}
              type="button"
              role="tab"
              aria-selected={active}
              onClick={() => setTab(id)}
              className={`inline-flex min-h-[36px] shrink-0 items-center gap-1.5 rounded-xl px-3 text-xs font-medium transition-colors ${
                active ? 'bg-surface font-semibold text-ink' : 'text-muted hover:text-ink'
              }`}
            >
              <Icon className={`h-3.5 w-3.5 ${active ? 'text-accent' : ''}`} />
              {label}
            </button>
          );
        })}
      </div>

      {/* Bespoke 2-Pane Studio Layout */}
      <div className="grid grid-cols-1 sm:grid-cols-[13.5rem_minmax(0,1fr)]">
        {/* Left Vertical Bookplate Rail */}
        <aside className="hidden border-r border-border bg-bg px-3.5 py-4 sm:flex sm:flex-col sm:justify-between">
          <div role="tablist" aria-label="Settings categories" className="space-y-1">
            {TABS.map(({ id, label, icon: Icon }) => {
              const active = tab === id;
              return (
                <button
                  key={id}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => setTab(id)}
                  className={`relative flex w-full items-center gap-2.5 rounded-lg px-3 py-2.5 text-left text-xs transition-colors duration-150 focus:outline-none focus-visible:ring-1 focus-visible:ring-accent ${
                    active
                      ? 'bg-surface font-semibold text-ink'
                      : 'font-medium text-muted hover:bg-surface hover:text-ink'
                  }`}
                >
                  {active && (
                    <span
                      aria-hidden="true"
                      className="absolute inset-y-2 left-0 w-[2.5px] rounded-r-full bg-accent"
                    />
                  )}
                  <Icon className={`h-3.5 w-3.5 shrink-0 ${active ? 'text-accent' : 'text-muted'}`} />
                  <span className={active ? 'font-medium text-[13px]' : ''}>{label}</span>
                </button>
              );
            })}
          </div>
          <p className="px-3 pt-6 text-xs leading-relaxed text-muted">
            Local-only preferences. Press <kbd className="rounded border border-border px-1.5 py-0.5 text-xs text-ink">Esc</kbd> to close.
          </p>
        </aside>

        {/* Right Focused Stage — fixed height so the popup never jumps when switching tabs */}
        <div className="h-[65vh] overflow-y-auto px-5 py-6 sm:h-[34rem] sm:max-h-[75vh] sm:px-8 sm:py-7">
          {/* 1. APPEARANCE */}
          {tab === 'appearance' && (
            <div key="appearance" className="animate-pk-fade space-y-5">
              <div>
                <h3 className="font-display text-lg font-semibold text-ink">Appearance</h3>
                <p className="mt-0.5 text-xs text-muted">
                  Pick the lighting that feels right for tonight&apos;s watch or read.
                </p>
              </div>

              <div className="grid grid-cols-1 gap-3 sm:grid-cols-3">
                {COZY_THEMES.map((item) => {
                  const selected = activeTheme === item.id;
                  const s = THEME_SWATCHES[item.id];
                  return (
                    <button
                      key={item.id}
                      type="button"
                      aria-pressed={selected}
                      onClick={() => {
                        setTheme(item.id);
                        flashSaved();
                      }}
                      className={`group flex flex-col gap-3 rounded-2xl border p-3 text-left transition-all duration-150 active:scale-[0.98] ${
                        selected
                          ? 'border-accent bg-elevated ring-1 ring-accent'
                          : 'border-border bg-bg hover:border-accent'
                      }`}
                    >
                      {/* Miniature Pokayori room preview */}
                      <div
                        aria-hidden="true"
                        className="relative flex h-20 w-full flex-col justify-between overflow-hidden rounded-xl border p-2.5"
                        style={{ backgroundColor: s.bg, borderColor: s.border }}
                      >
                        <div className="flex items-center justify-between">
                          <span className="h-1.5 w-8 rounded-full" style={{ backgroundColor: s.ink, opacity: 0.7 }} />
                          {selected ? (
                            <span
                              className="flex h-4 w-4 items-center justify-center rounded-full"
                              style={{ backgroundColor: s.accent, color: s.bg }}
                            >
                              <Check className="h-2.5 w-2.5 stroke-[3]" />
                            </span>
                          ) : (
                            <span className="h-2 w-2 rounded-full" style={{ backgroundColor: s.accent }} />
                          )}
                        </div>
                        <div className="grid grid-cols-3 gap-1.5">
                          <span className="h-7 rounded" style={{ backgroundColor: s.surface }} />
                          <span className="h-7 rounded" style={{ backgroundColor: s.surface }} />
                          <span className="h-7 rounded" style={{ backgroundColor: s.accent, opacity: 0.85 }} />
                        </div>
                      </div>

                      <div>
                        <span className="block truncate font-sans text-sm font-medium text-ink">
                          {item.label}
                        </span>
                        <p className="mt-0.5 text-[11px] text-muted">{item.description}</p>
                      </div>
                    </button>
                  );
                })}
              </div>

              <p className="rounded-xl border border-border bg-bg px-3.5 py-2.5 text-[11px] text-muted">
                Motion respects your OS <code className="text-ink">prefers-reduced-motion</code> setting automatically.
              </p>
            </div>
          )}

          {/* 2. PLAYBACK */}
          {tab === 'playback' && (
            <div key="playback" className="animate-pk-fade space-y-5">
              <div>
                <h3 className="font-display text-lg font-semibold text-ink">Video &amp; Playback</h3>
                <p className="mt-0.5 text-xs text-muted">
                  Applied automatically across anime, movies, and TV series.
                </p>
              </div>

              <div className="space-y-2 rounded-2xl border border-border bg-bg p-3.5">
                <div className="flex items-center justify-between text-xs">
                  <label htmlFor="pref-volume" className="font-medium text-ink">
                    Default Volume
                  </label>
                  <span className="font-semibold tabular-nums text-accent">
                    {prefs.muted ? 'Muted' : `${Math.round(prefs.volume * 100)}%`}
                  </span>
                </div>
                <input
                  id="pref-volume"
                  type="range"
                  min={0}
                  max={100}
                  step={5}
                  value={prefs.muted ? 0 : Math.round(prefs.volume * 100)}
                  onChange={(e) => {
                    const v = Number(e.target.value) / 100;
                    updatePrefs({ volume: v, muted: v === 0 });
                  }}
                  className="h-1.5 w-full cursor-pointer accent-accent"
                />
              </div>

              <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted">
                    Speed
                  </p>
                  <div className="grid grid-cols-3 gap-1.5" role="group" aria-label="Default playback speed">
                    {SPEED_OPTIONS.map((rate) => (
                      <button
                        key={rate}
                        type="button"
                        aria-pressed={prefs.speed === rate}
                        onClick={() => updatePrefs({ speed: rate })}
                        className={`h-8 rounded-lg border text-xs font-medium transition-all duration-150 active:scale-95 ${
                          prefs.speed === rate
                            ? 'border-accent bg-accent font-semibold text-accent-ink'
                            : 'border-border bg-bg text-muted hover:text-ink'
                        }`}
                      >
                        {rate === 1 ? '1x' : `${rate}x`}
                      </button>
                    ))}
                  </div>
                </div>

                <div className="space-y-1.5">
                  <p className="text-[10px] font-semibold uppercase tracking-widest text-muted">
                    Skip Interval
                  </p>
                  <div className="grid grid-cols-4 gap-1.5" role="group" aria-label="Seek skip interval">
                    {SKIP_OPTIONS.map((sec) => (
                      <button
                        key={sec}
                        type="button"
                        aria-pressed={prefs.skipStep === sec}
                        onClick={() => updatePrefs({ skipStep: sec })}
                        className={`h-8 rounded-lg border text-xs font-medium transition-all duration-150 active:scale-95 ${
                          prefs.skipStep === sec
                            ? 'border-accent bg-accent font-semibold text-accent-ink'
                            : 'border-border bg-bg text-muted hover:text-ink'
                        }`}
                      >
                        {sec}s
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              <div className="divide-y divide-border/60 rounded-2xl border border-border bg-bg px-4 py-1">
                <SwitchRow
                  id="pref-autoplay"
                  label="Autoplay on load"
                  hint="Begin playing as soon as the stream is ready."
                  checked={prefs.autoplay}
                  onChange={(autoplay) => updatePrefs({ autoplay })}
                />
                <SwitchRow
                  id="pref-autonext"
                  label="Auto-next episode"
                  hint="Move to the next episode automatically when finished."
                  checked={prefs.autoNext}
                  onChange={(autoNext) => updatePrefs({ autoNext })}
                />
                <SwitchRow
                  id="pref-autoskip"
                  label="Auto-skip OP / ED"
                  hint="Skip verified opening and ending sequences."
                  checked={prefs.autoSkip}
                  onChange={(autoSkip) => updatePrefs({ autoSkip })}
                />
                <SwitchRow
                  id="pref-theater"
                  label="Default Theater Mode"
                  hint="Expand player full-width with episodes below."
                  checked={prefs.theaterMode}
                  onChange={(theaterMode) => updatePrefs({ theaterMode })}
                />
                <SwitchRow
                  id="pref-framextv"
                  label="FrameXTV external player"
                  hint="Offer FrameXTV for movies and TV. Ad-free playback is not documented."
                  checked={prefs.externalFrameXtv}
                  onChange={(externalFrameXtv) => updatePrefs({ externalFrameXtv })}
                />
              </div>

              <div className="border-t border-border pt-5">
                <h4 className="font-display text-base font-semibold text-ink">Subtitle Appearance</h4>
                <p className="mt-0.5 text-xs text-muted">
                  Live preview of how captions render over video streams.
                </p>
              </div>

              <div
                aria-label="Subtitle live preview"
                className="relative h-40 w-full overflow-hidden rounded-2xl border border-border bg-[#110f0d]"
              >
                <div
                  aria-hidden="true"
                  className="absolute inset-0 bg-gradient-to-t from-black/70 via-transparent to-black/30"
                />
                <span className="absolute left-3 top-2.5 text-[10px] font-semibold uppercase tracking-widest text-zinc-400">
                  Preview
                </span>
                <div
                  style={{ bottom: `${prefs.subStyle.position}%` }}
                  className="absolute inset-x-4 flex justify-center text-center"
                >
                  <span
                    style={{
                      fontSize: `${prefs.subStyle.size}px`,
                      backgroundColor: `rgba(0, 0, 0, ${prefs.subStyle.bgOpacity / 100})`,
                    }}
                    className={`rounded-md px-3 py-1 leading-snug text-white [text-shadow:0_2px_4px_rgba(0,0,0,0.95)] ${
                      prefs.subStyle.bold ? 'font-bold' : 'font-medium'
                    }`}
                  >
                    The journey is just as warm as the destination.
                  </span>
                </div>
              </div>

              <div className="space-y-3 rounded-2xl border border-border bg-bg p-4">
                <label className="block space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium text-ink">Text size</span>
                    <span className="tabular-nums text-accent">{prefs.subStyle.size}px</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Subtitle text size"
                    min={12}
                    max={40}
                    step={1}
                    value={prefs.subStyle.size}
                    onChange={(e) => updateSubStyle({ size: Number(e.target.value) })}
                    className="h-1.5 w-full cursor-pointer accent-accent"
                  />
                </label>

                <label className="block space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium text-ink">Bottom offset</span>
                    <span className="tabular-nums text-accent">{prefs.subStyle.position}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Subtitle bottom position"
                    min={2}
                    max={40}
                    step={1}
                    value={prefs.subStyle.position}
                    onChange={(e) => updateSubStyle({ position: Number(e.target.value) })}
                    className="h-1.5 w-full cursor-pointer accent-accent"
                  />
                </label>

                <label className="block space-y-1.5 text-xs">
                  <div className="flex justify-between">
                    <span className="font-medium text-ink">Backdrop opacity</span>
                    <span className="tabular-nums text-accent">{prefs.subStyle.bgOpacity}%</span>
                  </div>
                  <input
                    type="range"
                    aria-label="Subtitle background opacity"
                    min={0}
                    max={100}
                    step={5}
                    value={prefs.subStyle.bgOpacity}
                    onChange={(e) => updateSubStyle({ bgOpacity: Number(e.target.value) })}
                    className="h-1.5 w-full cursor-pointer accent-accent"
                  />
                </label>

                <div className="border-t border-border pt-1">
                  <SwitchRow
                    id="pref-sub-bold"
                    label="Bold captions"
                    hint="Easier to read over bright animation."
                    checked={prefs.subStyle.bold}
                    onChange={(bold) => updateSubStyle({ bold })}
                  />
                </div>
              </div>
            </div>
          )}

          {/* 3. READING */}
          {tab === 'reading' && (
            <div key="reading" className="animate-pk-fade space-y-6">
              <div>
                <h3 className="font-display text-lg font-semibold text-ink">Manga &amp; Manhwa Reading</h3>
                <p className="mt-0.5 text-xs text-muted">
                  Synced directly with the Reading Room preferences drawer.
                </p>
              </div>

              <div className="space-y-2">
                <p className="text-xs font-medium text-ink">Default page column width</p>
                <div className="grid grid-cols-2 gap-3 sm:grid-cols-4" role="group" aria-label="Default reader page width">
                  {([
                    { id: 'compact', label: 'Compact', note: '600px', w: 'w-1/2' },
                    { id: 'standard', label: 'Standard', note: '700–780px', w: 'w-2/3' },
                    { id: 'wide', label: 'Wide', note: '920px', w: 'w-5/6' },
                    { id: 'full', label: 'Full', note: 'Edge-to-edge', w: 'w-full' },
                  ] as const satisfies ReadonlyArray<{ id: ReaderWidth; label: string; note: string; w: string }>).map((opt) => {
                    const selected = readerPrefs.width === opt.id;
                    return (
                      <button
                        key={opt.id}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateReaderPrefs({ width: opt.id })}
                        className={`flex flex-col items-center gap-2.5 rounded-xl border p-3 transition-colors duration-150 ${
                          selected
                            ? 'border-accent bg-elevated ring-1 ring-accent'
                            : 'border-border bg-bg hover:border-accent'
                        }`}
                      >
                        <div className="flex h-12 w-full flex-col items-center justify-center gap-1 rounded-lg border border-border bg-surface p-2">
                          <span className={`block h-2 rounded-sm ${opt.w} ${selected ? 'bg-accent' : 'bg-muted opacity-45'}`} />
                          <span className={`block h-3 rounded-sm ${opt.w} ${selected ? 'bg-accent opacity-75' : 'bg-muted opacity-30'}`} />
                        </div>
                        <div className="text-center">
                          <p className="font-sans text-xs font-medium text-ink">{opt.label}</p>
                          <p className="text-xs text-muted">{opt.note}</p>
                        </div>
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-xs font-medium text-ink">Default reading layout</p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Default reading layout">
                  {([
                    { id: null, label: 'Auto (by format)' },
                    { id: 'single', label: 'Single page' },
                    { id: 'double', label: 'Double spread' },
                    { id: 'vertical', label: 'Vertical scroll' },
                  ] as const satisfies ReadonlyArray<{ id: ReaderMode | null; label: string }>).map((opt) => {
                    const selected = readerPrefs.mode === opt.id;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateReaderPrefs({ mode: opt.id })}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-accent bg-elevated text-accent'
                            : 'border-border bg-bg text-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>

              <div className="space-y-2 border-t border-border pt-4">
                <p className="text-xs font-medium text-ink">Default page direction</p>
                <div className="flex flex-wrap gap-2" role="group" aria-label="Default page direction">
                  {([
                    { id: null, label: 'Auto (RTL manga / LTR manhwa)' },
                    { id: 'rtl', label: 'Right to left' },
                    { id: 'ltr', label: 'Left to right' },
                  ] as const satisfies ReadonlyArray<{ id: ReadingDirection | null; label: string }>).map((opt) => {
                    const selected = readerPrefs.direction === opt.id;
                    return (
                      <button
                        key={opt.label}
                        type="button"
                        aria-pressed={selected}
                        onClick={() => updateReaderPrefs({ direction: opt.id })}
                        className={`rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors ${
                          selected
                            ? 'border-accent bg-elevated text-accent'
                            : 'border-border bg-bg text-muted hover:text-ink'
                        }`}
                      >
                        {opt.label}
                      </button>
                    );
                  })}
                </div>
              </div>
            </div>
          )}

          {/* 4. LIBRARY & HISTORY */}
          {tab === 'library' && (
            <div key="library" className="animate-pk-fade space-y-6">
              <div className="flex flex-wrap items-baseline justify-between gap-2">
                <div>
                  <h3 className="font-display text-lg font-semibold text-ink">Library &amp; History</h3>
                  <p className="mt-0.5 text-xs text-muted">
                    Kept privately in this browser—no accounts, no cloud sync, no tracking.
                  </p>
                </div>
                <span className="inline-flex items-center gap-1.5 text-xs text-muted">
                  <span className="h-1.5 w-1.5 rounded-full bg-accent" aria-hidden="true" />
                  On-device only
                </span>
              </div>

              {/* Editorial Ledger (no generic KPI boxes) */}
              <div className="divide-y divide-border border-y border-border">
                <div className="flex items-center justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-sm font-medium text-ink">Viewing &amp; reading trail</span>
                      <span className="font-sans text-sm font-medium tabular-nums text-accent">
                        {historyCount} {historyCount === 1 ? 'title' : 'titles'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Powers your recently opened strip and home suggestions.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={historyCount === 0}
                    onClick={() => {
                      clearViewHistory();
                      setHistoryCount(0);
                      flashSaved();
                    }}
                    className="shrink-0 text-xs font-medium text-muted underline-offset-4 transition-colors hover:text-ink hover:underline disabled:pointer-events-none disabled:opacity-35"
                  >
                    Clear view history
                  </button>
                </div>

                <div className="flex items-center justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-sm font-medium text-ink">Starred favorites</span>
                      <span className="font-sans text-sm font-medium tabular-nums text-accent">
                        {favoritesCount} {favoritesCount === 1 ? 'title' : 'titles'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Saved alongside your personal shelf and included in backups.
                    </p>
                  </div>
                  <span className="shrink-0 text-[11px] text-muted">Included in backup</span>
                </div>

                <div className="flex items-center justify-between gap-4 py-3.5">
                  <div className="min-w-0">
                    <div className="flex items-baseline gap-2.5">
                      <span className="text-sm font-medium text-ink">Hidden recommendations</span>
                      <span className="font-sans text-sm font-medium tabular-nums text-accent">
                        {dismissedCount} {dismissedCount === 1 ? 'title' : 'titles'}
                      </span>
                    </div>
                    <p className="mt-0.5 text-[11px] text-muted">
                      Titles you chose not to see again on the home page.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={dismissedCount === 0}
                    onClick={() => {
                      clearDismissedRecommendations();
                      setDismissedCount(0);
                      flashSaved();
                    }}
                    className="shrink-0 text-xs font-medium text-muted underline-offset-4 transition-colors hover:text-ink hover:underline disabled:pointer-events-none disabled:opacity-35"
                  >
                    Reset dismissed recommendations
                  </button>
                </div>
              </div>
            </div>
          )}

          {/* 5. ACCESSIBILITY */}
          {tab === 'accessibility' && (
            <div key="accessibility" className="animate-pk-fade space-y-5">
              <div>
                <h3 className="font-display text-lg font-semibold text-ink">Accessibility</h3>
                <p className="mt-0.5 text-xs text-muted">
                  Controls for reading comfort, keyboard navigation, and motion.
                </p>
              </div>

              <div className="divide-y divide-border rounded-xl border border-border bg-bg px-4">
                <SwitchRow
                  id="pref-autohide-reader"
                  label="Auto-hide reader toolbar"
                  hint="Keep reading controls visible at all times when turned off."
                  checked={readerPrefs.autoHideChrome}
                  onChange={(autoHideChrome) => updateReaderPrefs({ autoHideChrome })}
                />
              </div>

              <div className="space-y-2 rounded-xl border border-border bg-bg p-4 text-xs text-muted">
                <p className="font-medium text-ink">Keyboard &amp; Motion</p>
                <p>
                  Press <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 text-ink">/</kbd> or{' '}
                  <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 text-ink">Ctrl+K</kbd> anywhere to search,{' '}
                  <kbd className="rounded border border-border bg-surface px-1.5 py-0.5 text-ink">Esc</kbd> to close dialogs, and arrow keys to turn pages in the reader.
                </p>
                <p>
                  Pokayori automatically honors your operating system&apos;s reduced-motion setting.
                </p>
              </div>
            </div>
          )}

          {/* 6. DATA MANAGEMENT */}
          {tab === 'data' && (
            <div key="data" className="animate-pk-fade space-y-6">
              <div>
                <h3 className="font-display text-lg font-semibold text-ink">Data Management</h3>
                <p className="mt-0.5 text-xs text-muted">
                  Export or restore your shelf, favorites, and preferences as a portable JSON file.
                </p>
              </div>

              {/* Bookplate Archive Strip */}
              <div className="space-y-3 border-l-2 border-accent pl-4">
                <div className="flex flex-wrap items-center justify-between gap-4">
                  <div>
                    <p className="font-sans text-sm font-medium text-ink">Portable archive</p>
                    <p className="mt-0.5 text-xs text-muted">
                      {entries.length} shelf {entries.length === 1 ? 'title' : 'titles'}, favorites, and player preferences in one JSON file.
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    <Button size="sm" onClick={handleExportFullBackup}>
                      <Download className="h-3.5 w-3.5" aria-hidden="true" />
                      Export
                    </Button>
                    <Button variant="secondary" size="sm" onClick={() => importInputRef.current?.click()}>
                      <Upload className="h-3.5 w-3.5" aria-hidden="true" />
                      Import
                    </Button>
                    <input
                      ref={importInputRef}
                      type="file"
                      accept="application/json,.json"
                      aria-label="Import Pokayori backup JSON"
                      onChange={handleImportBackup}
                      className="hidden"
                    />
                  </div>
                </div>

                {backupMessage && (
                  <p
                    role={backupMessage.kind === 'error' ? 'alert' : 'status'}
                    className={`rounded-lg border px-3 py-2 text-xs font-medium ${
                      backupMessage.kind === 'error'
                        ? 'border-border bg-bg text-rose'
                        : 'border-border bg-bg text-ink'
                    }`}
                  >
                    {backupMessage.text}
                  </p>
                )}
              </div>

              {/* Quiet Factory Defaults Row */}
              <div className="border-t border-border pt-4">
                {!confirmReset ? (
                  <div className="flex flex-wrap items-center justify-between gap-3">
                    <div>
                      <p className="text-xs font-medium text-ink">Restore defaults</p>
                      <p className="text-[11px] text-muted">
                        Resets theme, player, and reader settings. Your shelf stays untouched.
                      </p>
                    </div>
                    <button
                      type="button"
                      onClick={() => setConfirmReset(true)}
                      className="inline-flex items-center gap-1.5 text-xs font-medium text-rose underline-offset-4 transition-opacity hover:opacity-80 hover:underline"
                    >
                      <RotateCcw className="h-3.5 w-3.5" aria-hidden="true" />
                      Reset preferences
                    </button>
                  </div>
                ) : (
                  <div className="animate-pk-fade flex flex-wrap items-center justify-between gap-3 rounded-xl border border-border bg-bg px-3.5 py-2.5">
                    <p className="text-xs font-medium text-ink">Restore all preferences to defaults?</p>
                    <div className="flex items-center gap-2">
                      <Button variant="secondary" size="sm" onClick={() => setConfirmReset(false)}>
                        Cancel
                      </Button>
                      <Button variant="danger" size="sm" onClick={handleConfirmReset}>
                        Confirm reset
                      </Button>
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}
        </div>
      </div>
    </div>
  );
}
