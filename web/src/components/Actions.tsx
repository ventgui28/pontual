import { useState } from 'react';

import { Icon } from './Icon';

// Storage can be blocked: favourites then just do not stick.
function read(key: string): string[] {
  try {
    const value: unknown = JSON.parse(window.localStorage.getItem(key) ?? '[]');
    return Array.isArray(value) ? value.filter((id) => typeof id === 'string') : [];
  } catch {
    return [];
  }
}

/** "Favoritar" and "Partilhar", for a line or a stop. */
export function Actions({ storageKey, id }: { storageKey: string; id: string }) {
  const [saved, setSaved] = useState(() => read(storageKey));
  const [shared, setShared] = useState('');
  const favourite = saved.includes(id);

  const toggle = () => {
    const next = favourite ? saved.filter((other) => other !== id) : [...saved, id];
    setSaved(next);
    try {
      window.localStorage.setItem(storageKey, JSON.stringify(next));
    } catch {
      // Kept for this visit only.
    }
  };
  const share = async () => {
    try {
      await navigator.clipboard.writeText(window.location.href);
      setShared('Ligação copiada');
    } catch {
      setShared('Não foi possível copiar');
    }
  };

  return (
    <div className="line-actions">
      <span role="status">{shared}</span>
      <button type="button" aria-pressed={favourite} onClick={toggle}>
        <Icon name="star" />
        Favoritar
      </button>
      <button type="button" onClick={() => void share()}>
        <Icon name="share" />
        Partilhar
      </button>
    </div>
  );
}
