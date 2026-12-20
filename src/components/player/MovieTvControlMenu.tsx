'use client';

import { createPortal } from 'react-dom';
import { ListVideo, Maximize, Minimize, PictureInPicture2 } from 'lucide-react';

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
      title="Episodes" aria-haspopup="dialog" onClick={event => { event.stopPropagation(); onOpen(); }}><ListVideo size={21} /></button>
  </>, host);
}
