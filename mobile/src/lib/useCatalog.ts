import { useEffect, useState } from 'react';
import { getCatalog, type Format, type Story } from './catalog';

export function useCatalog(query: string, format: Format) {
  const [result, setResult] = useState<{ key: string; items: Story[]; error: boolean } | null>(null);
  const [attempt, setAttempt] = useState(0);
  const key = JSON.stringify([query, format, attempt]);
  useEffect(() => {
    const controller = new AbortController();
    const timer = setTimeout(() => {
      getCatalog(query, format, controller.signal)
        .then(items => { if (!controller.signal.aborted) setResult({ key, items, error: false }); })
        .catch(() => { if (!controller.signal.aborted) setResult({ key, items: [], error: true }); });
    }, query ? 350 : 0);
    return () => { clearTimeout(timer); controller.abort(); };
  }, [query, format, key]);
  return { items: result?.items ?? [], loading: result?.key !== key, error: result?.key === key && result.error, retry: () => setAttempt(value => value + 1) };
}
