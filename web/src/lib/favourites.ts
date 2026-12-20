/** Saved lines and stops. They stay in this browser: there are no accounts. */
import { useSyncExternalStore } from 'react';

export interface Favourite {
  type: 'line' | 'stop';
  id: string;
  /** What the person calls it: "Casa", "Trabalho"... */
  name?: string;
}

const KEY = 'pontual-favourites';
const OLD_KEYS = [
  ['stop', 'pontual-favourite-stops'],
  ['line', 'pontual-favourite-lines'],
] as const;

const listeners = new Set<() => void>();
/** Used when storage is blocked: favourites then last for this visit only. */
let memory: Favourite[] = [];
let cache: { raw: string; list: Favourite[] } = { raw: '', list: [] };

function parse(text: string | null): unknown[] {
  try {
    const value: unknown = JSON.parse(text ?? '[]');
    return Array.isArray(value) ? value : [];
  } catch {
    return [];
  }
}

function isFavourite(value: unknown): value is Favourite {
  if (typeof value !== 'object' || value === null) {
    return false;
  }
  const { type, id, name } = value as Record<string, unknown>;
  return (
    (type === 'line' || type === 'stop') &&
    typeof id === 'string' &&
    (name === undefined || typeof name === 'string')
  );
}

/** What earlier versions saved: two plain lists of identifiers. */
function old(): string {
  return JSON.stringify(
    OLD_KEYS.flatMap(([type, key]) =>
      parse(window.localStorage.getItem(key))
        .filter((id) => typeof id === 'string')
        .map((id) => ({ type, id })),
    ),
  );
}

function snapshot(): Favourite[] {
  let raw: string;
  try {
    raw = window.localStorage.getItem(KEY) ?? old();
  } catch {
    return memory;
  }
  if (raw !== cache.raw) {
    cache = { raw, list: parse(raw).filter(isFavourite) };
  }
  return cache.list;
}

function save(list: Favourite[]) {
  memory = list;
  try {
    window.localStorage.setItem(KEY, JSON.stringify(list));
  } catch {
    // Kept in memory only.
  }
  for (const listener of listeners) {
    listener();
  }
}

function subscribe(listener: () => void) {
  listeners.add(listener);
  window.addEventListener('storage', listener);
  return () => {
    listeners.delete(listener);
    window.removeEventListener('storage', listener);
  };
}

const same = (a: Favourite, b: Pick<Favourite, 'type' | 'id'>) =>
  a.type === b.type && a.id === b.id;

export function toggleFavourite(type: Favourite['type'], id: string) {
  const list = snapshot();
  const rest = list.filter((item) => !same(item, { type, id }));
  save(rest.length < list.length ? rest : [...list, { type, id }]);
}

export function renameFavourite(favourite: Favourite, name: string) {
  save(
    snapshot().map((item) => {
      if (!same(item, favourite)) {
        return item;
      }
      const { type, id } = item;
      return name === '' ? { type, id } : { type, id, name };
    }),
  );
}

/** One place up (-1) or down (1). */
export function moveFavourite(favourite: Favourite, step: -1 | 1) {
  const list = [...snapshot()];
  const from = list.findIndex((item) => same(item, favourite));
  const item = list[from];
  const other = list[from + step];
  if (item && other) {
    list[from] = other;
    list[from + step] = item;
    save(list);
  }
}

export function useFavourites(): Favourite[] {
  return useSyncExternalStore(subscribe, snapshot);
}
