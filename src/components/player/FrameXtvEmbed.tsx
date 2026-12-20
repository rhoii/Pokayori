'use client';

import { useEffect, useRef, useState, type RefObject } from 'react';

// Keep the iframe mounted when its own episode drawer changes the episode.
export function FrameXtvEmbed({ url, identityKey, reload, internalTarget, frame, title, onLoad }: {
  url: string; identityKey: string; reload: number; internalTarget: RefObject<string | null>;
  frame: RefObject<HTMLIFrameElement | null>; title: string; onLoad?: () => void;
}) {
  const [source, setSource] = useState(url);
  const [version, setVersion] = useState(0);
  const previous = useRef({ identityKey, reload });
  useEffect(() => {
    if (previous.current.identityKey === identityKey && previous.current.reload === reload) return;
    const reloaded = previous.current.reload !== reload;
    previous.current = { identityKey, reload };
    if (!reloaded && internalTarget.current === identityKey) {
      internalTarget.current = null;
      return;
    }
    internalTarget.current = null;
    setSource(url);
    setVersion(n => n + 1);
  }, [url, reload, identityKey, internalTarget]);

  return <iframe key={version} ref={frame} title={title} src={source} onLoad={onLoad}
    referrerPolicy="strict-origin-when-cross-origin"
    allow="autoplay; fullscreen; encrypted-media; picture-in-picture" allowFullScreen
    className="block aspect-video w-full rounded-xl bg-black" />;
}
