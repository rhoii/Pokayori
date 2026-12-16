'use client';

import React, { useEffect } from 'react';
import { SettingsClient } from './SettingsClient';

export function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  useEffect(() => {
    if (!open) return;
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') onClose();
    };
    const prevOverflow = document.body.style.overflow;
    document.body.style.overflow = 'hidden';
    window.addEventListener('keydown', onKeyDown);
    return () => {
      document.body.style.overflow = prevOverflow;
      window.removeEventListener('keydown', onKeyDown);
    };
  }, [open, onClose]);

  if (!open) return null;

  return (
    <div
      role="dialog"
      aria-modal="true"
      aria-label="Pokayori Settings"
      className="fixed inset-0 z-50 flex items-center justify-center p-4 sm:p-6"
    >
      <div
        aria-hidden="true"
        onClick={onClose}
        className="animate-pk-fade fixed inset-0 bg-black/75 backdrop-blur-sm"
      />
      <div className="animate-pk-pop relative z-10 w-full max-w-[56rem]">
        <SettingsClient onClose={onClose} />
      </div>
    </div>
  );
}
