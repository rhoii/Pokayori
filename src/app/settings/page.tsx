import React from 'react';
import type { Metadata } from 'next';
import { SettingsClient } from '@/components/settings/SettingsClient';

export const metadata: Metadata = {
  title: 'Settings',
  description: 'Customize your Pokayori theme, playback, subtitles, reader, and personal data backups.',
  robots: { index: false, follow: false },
};

export default function SettingsPage() {
  return <SettingsClient />;
}
