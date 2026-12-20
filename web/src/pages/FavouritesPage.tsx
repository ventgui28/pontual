import { Link } from 'react-router';

import { Arrivals } from '../components/Arrivals';
import { Icon } from '../components/Icon';
import { useLines, useStop } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import {
  type Favourite,
  moveFavourite,
  renameFavourite,
  toggleFavourite,
  useFavourites,
} from '../lib/favourites';

const SUGGESTIONS = ['Casa', 'Trabalho', 'Escola', 'Hospital'];

interface CardProps {
  favourite: Favourite;
  title: string;
  first: boolean;
  last: boolean;
}

function Card({ favourite, title, first, last }: CardProps) {
  const { type, id, name } = favourite;
  const shown = name ?? title;
  const path = `/${type === 'stop' ? 'paragens' : 'linhas'}/${encodeURIComponent(id)}`;
  return (
    <li className="panel stop-card">
      <h2>
        <Icon name={type === 'stop' ? 'pin' : 'bus'} />
        <Link to={path}>{shown}</Link>
      </h2>
      {name !== undefined && <p className="hint">{title}</p>}
      {type === 'stop' && <Arrivals stopId={id} limit={3} />}
      <div className="manage">
        <label>
          Nome
          <input
            list="nomes"
            maxLength={40}
            defaultValue={name ?? ''}
            onChange={(event) => {
              renameFavourite(favourite, event.target.value);
            }}
          />
        </label>
        <button
          type="button"
          disabled={first}
          aria-label={`Subir ${shown}`}
          onClick={() => {
            moveFavourite(favourite, -1);
          }}
        >
          ↑
        </button>
        <button
          type="button"
          disabled={last}
          aria-label={`Descer ${shown}`}
          onClick={() => {
            moveFavourite(favourite, 1);
          }}
        >
          ↓
        </button>
        <button
          type="button"
          aria-label={`Remover ${shown}`}
          onClick={() => {
            toggleFavourite(type, id);
          }}
        >
          Remover
        </button>
      </div>
    </li>
  );
}

function StopCard(props: Omit<CardProps, 'title'>) {
  const stop = useStop(props.favourite.id);
  return <Card {...props} title={stop.data?.name ?? `Paragem ${props.favourite.id}`} />;
}

export function FavouritesPage() {
  useDocumentTitle('Favoritos');
  const favourites = useFavourites();
  const lines = useLines();
  return (
    <div className="page">
      <h1>Favoritos</h1>
      <p className="hint">Ficam guardados só neste navegador. Não precisas de conta.</p>
      <datalist id="nomes">
        {SUGGESTIONS.map((value) => (
          <option key={value} value={value} />
        ))}
      </datalist>
      {favourites.length === 0 && (
        <p>
          Ainda não tens favoritos. Abre uma <Link to="/paragens">paragem</Link> ou uma{' '}
          <Link to="/linhas">linha</Link> e carrega em “Favoritar”.
        </p>
      )}
      <ul className="saved">
        {favourites.map((favourite, index) => {
          const props = {
            favourite,
            first: index === 0,
            last: index === favourites.length - 1,
          };
          const key = `${favourite.type} ${favourite.id}`;
          if (favourite.type === 'stop') {
            return <StopCard key={key} {...props} />;
          }
          const line = lines.data?.find((item) => item.id === favourite.id);
          return (
            <Card
              key={key}
              {...props}
              title={line ? `${line.id} · ${line.long_name}` : `Linha ${favourite.id}`}
            />
          );
        })}
      </ul>
    </div>
  );
}
