'use client';

import React from 'react';
import { Modal } from '@/components/ui/Modal';
import { SettingsClient } from './SettingsClient';

export function SettingsModal({ open, onClose }: { open: boolean; onClose: () => void }) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      ariaLabel="Pokayori Settings"
      maxWidthClass="max-w-[56rem]"
      panelClassName="bg-transparent border-0 shadow-none max-h-[90vh]"
    >
      <SettingsClient onClose={onClose} />
    </Modal>
  );
}
