'use client';

import { createPortal } from 'react-dom';
import { List, Maximize, Minimize, PictureInPicture2 } from 'lucide-react';

export function MovieTvControlMenu({ host, fullscreen, onToggle }: {
  host: HTMLElement; fullscreen: boolean; onToggle: () => void;
}) {
  return createPortal(<button type="button" className="movie-tv-control-trigger"
    aria-label={fullscreen ? 'Exit fullscreen' : 'Enter fullscreen'} onClick={event => { event.stopPropagation(); onToggle(); }}>
    {fullscreen ? <Minimize size={20} /> : <Maximize size={20} />}
  </button>, host);
}

export function MovieTvEpisodeTrigger({ host, onOpen, onPip, pipSupported }: {
  host: HTMLElement; onOpen: () => void; onPip: () => void; pipSupported: boolean;
}) {
  return createPortal(<>
    {pipSupported && <button type="button" aria-label="Picture in picture" title="Picture in picture" onClick={event => { event.stopPropagation(); onPip(); }}>
      <PictureInPicture2 size={21} />
    </button>}
    <button type="button" className="movie-tv-episode-trigger" aria-label="Episodes"
      title="Episodes" aria-haspopup="dialog" onClick={event => { event.stopPropagation(); onOpen(); }}><List size={21} aria-hidden="true" /></button>
  </>, host);
}

// The external player owns its PiP control. This button lives in the parent
// frame so it remains available in Pokayori's container fullscreen.
export function EmbeddedEpisodeTrigger({ onOpen, visible, onReveal }: { onOpen: () => void; visible: boolean; onReveal: () => void }) {
  return <div className="movie-tv-embedded-controls" data-visible={visible} onPointerEnter={onReveal} onFocusCapture={onReveal}>
    <button type="button" className="movie-tv-embedded-episodes movie-tv-episode-trigger" aria-label="Episodes"
      aria-haspopup="dialog" title="Episodes" onClick={onOpen}>
      <List size={21} aria-hidden="true" />
    </button>
  </div>;
}
