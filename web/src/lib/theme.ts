/** Light by default; the person's choice is remembered. */
import { useEffect, useSyncExternalStore } from 'react';

export type Theme = 'light' | 'dark';

const KEY = 'pontual-theme';
const listeners = new Set<() => void>();
let chosen: Theme | null = null;

// Storage can be blocked (private browsing): the choice then lasts for this visit only.
function stored(): Theme | null {
  try {
    const value = window.localStorage.getItem(KEY);
    return value === 'light' || value === 'dark' ? value : null;
  } catch {
    return null;
  }
}

function current(): Theme {
  return chosen ?? stored() ?? 'light';
}

function subscribe(listener: () => void): () => void {
  listeners.add(listener);
  return () => {
    listeners.delete(listener);
  };
}

export function setTheme(theme: Theme): void {
  chosen = theme;
  try {
    window.localStorage.setItem(KEY, theme);
  } catch {
    // Kept in memory above.
  }
  listeners.forEach((listener) => {
    listener();
  });
}

export function useTheme(): Theme {
  const theme = useSyncExternalStore(subscribe, current);
  useEffect(() => {
    document.documentElement.dataset.theme = theme;
  }, [theme]);
  return theme;
}

// Applied before the first paint, so a dark page does not flash light.
document.documentElement.dataset.theme = current();
