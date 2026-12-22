import AsyncStorage from '@react-native-async-storage/async-storage';
import React, { createContext, useContext, useEffect, useRef, useState } from 'react';
import { Alert } from 'react-native';
import type { Story } from './catalog';

const KEY = 'pokayori.mobile.shelf.v1';
type ShelfContext = { stories: Story[]; ready: boolean; toggle: (story: Story) => void };
const Context = createContext<ShelfContext | null>(null);

export function MobileShelfProvider({ children }: { children: React.ReactNode }) {
  const [stories, setStories] = useState<Story[]>([]);
  const [ready, setReady] = useState(false);
  const current = useRef<Story[]>([]);
  const writes = useRef(Promise.resolve());
  useEffect(() => {
    let active = true;
    AsyncStorage.getItem(KEY).then(raw => {
      if (!active || !raw) return;
      const parsed: unknown = JSON.parse(raw);
      if (Array.isArray(parsed)) {
        const valid = parsed.filter((item): item is Story => Boolean(item) &&
          typeof item.id === 'string' && typeof item.title === 'string');
        current.current = valid;
        setStories(valid);
      }
    }).catch(() => {}).finally(() => { if (active) setReady(true); });
    return () => { active = false; };
  }, []);
  function toggle(story: Story) {
    if (!ready) return;
    const next = current.current.some(item => item.id === story.id)
      ? current.current.filter(item => item.id !== story.id)
      : [story, ...current.current];
    current.current = next;
    setStories(next);
    writes.current = writes.current.catch(() => {}).then(() => AsyncStorage.setItem(KEY, JSON.stringify(next)))
      .catch(() => { Alert.alert('My Shelf', 'Could not save your shelf on this device. Please try again.'); });
  }
  return <Context.Provider value={{ stories, ready, toggle }}>{children}</Context.Provider>;
}

export function useMobileShelf() {
  const value = useContext(Context);
  if (!value) throw new Error('MobileShelfProvider is required');
  return value;
}
