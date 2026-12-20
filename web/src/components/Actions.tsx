import { useState } from 'react';

import { type Favourite, toggleFavourite, useFavourites } from '../lib/favourites';
import { Icon } from './Icon';

/** "Favoritar" and "Partilhar", for a line or a stop. */
export function Actions({ type, id }: { type: Favourite['type']; id: string }) {
  const favourite = useFavourites().some((item) => item.type === type && item.id === id);
  const [shared, setShared] = useState('');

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
      <button
        type="button"
        aria-pressed={favourite}
        onClick={() => {
          toggleFavourite(type, id);
        }}
      >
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
