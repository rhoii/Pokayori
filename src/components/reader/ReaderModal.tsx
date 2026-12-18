'use client';

import React from 'react';
import { Modal } from '@/components/ui/Modal';

interface ReaderModalProps {
  open: boolean;
  onClose: () => void;
  ariaLabel: string;
  maxWidthClass?: string;
  children: React.ReactNode;
}

export function ReaderModal({
  open,
  onClose,
  ariaLabel,
  maxWidthClass = 'max-w-[540px]',
  children,
}: ReaderModalProps) {
  return (
    <Modal
      open={open}
      onClose={onClose}
      ariaLabel={ariaLabel}
      maxWidthClass={maxWidthClass}
      panelClassName="bg-surface"
    >
      {children}
    </Modal>
  );
}
