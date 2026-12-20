import { Link, useNavigate } from 'react-router';

import { Alerts } from '../components/Alerts';
import { Arrivals } from '../components/Arrivals';
import { Icon } from '../components/Icon';
import { QueryState } from '../components/QueryState';
import { SearchBox } from '../components/SearchBox';
import { useLines, useStop, useStopsIn } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { usePosition } from '../hooks/usePosition';
import { type Favourite, useFavourites } from '../lib/favourites';
import { around, greeting, metresBetween } from '../lib/place';

const NEAR_STOPS = 3;
function Nearby() {
  const { position, problem, searching, ask } = usePosition();
  const stops = useStopsIn(position ? around(position) : null);
  const near = position
    ? (stops.data ?? [])
        .map((stop) => ({ stop, metres: metresBetween(position, stop) }))
        .sort((a, b) => a.metres - b.metres)
        .slice(0, NEAR_STOPS)
    : [];

  return (
    <section className="home-section" aria-labelledby="perto">
      <h2 id="perto">Perto de ti</h2>
      {!position && (
        <div className="panel invite">
          <p>Vê os próximos autocarros nas paragens mais próximas.</p>
          <button type="button" className="primary" disabled={searching} onClick={ask}>
            <Icon name="target" />
            {searching ? 'A procurar-te…' : 'Usar a minha localização'}
          </button>
          <p className="hint">A localização só é usada para encontrar paragens.</p>
        </div>
      )}
      <p role="status">{problem && `${problem} Podes pesquisar a paragem.`}</p>
      {position && <QueryState pending={stops.isPending} error={stops.error} />}
      {position && stops.data && near.length === 0 && <p>Não há paragens perto de ti.</p>}
      {near.map(({ stop, metres }) => (
        <article className="panel stop-card" key={stop.id}>
          <h3>
            <Link to={`/paragens/${encodeURIComponent(stop.id)}`}>{stop.name}</Link>
          </h3>
          <p className="hint">a cerca de {Math.max(10, Math.round(metres / 10) * 10)} m</p>
          <Arrivals stopId={stop.id} limit={2} />
        </article>
      ))}
    </section>
  );
}

function SavedStop({ favourite }: { favourite: Favourite }) {
  const stop = useStop(favourite.id);
  return (
    <article className="panel stop-card">
      <h3>
        <Link to={`/paragens/${encodeURIComponent(favourite.id)}`}>
          {favourite.name ?? stop.data?.name ?? `Paragem ${favourite.id}`}
        </Link>
      </h3>
      {favourite.name !== undefined && <p className="hint">{stop.data?.name}</p>}
      <Arrivals stopId={favourite.id} limit={2} />
    </article>
  );
}

function Saved() {
  const favourites = useFavourites();
  const stops = favourites.filter((item) => item.type === 'stop').slice(0, 3);
  const lines = favourites.filter((item) => item.type === 'line');
  return (
    <section className="home-section" aria-labelledby="favoritos">
      <h2 id="favoritos">Os teus favoritos</h2>
      <Alerts
        lineIds={lines.map((line) => line.id)}
        stopIds={stops.map((stop) => stop.id)}
        none="Sem avisos para os teus favoritos."
      />
      {favourites.length === 0 && (
        <p>Guarda uma paragem ou linha com o botão “Favoritar” para a ver aqui.</p>
      )}
      {stops.map((favourite) => (
        <SavedStop key={favourite.id} favourite={favourite} />
      ))}
      {lines.length > 0 && (
        <ul className="chips" aria-label="Linhas favoritas">
          {lines.map((line) => (
            <li key={line.id}>
              <Link to={`/linhas/${encodeURIComponent(line.id)}`}>
                <span className="tag">{line.id}</span> {line.name}
              </Link>
            </li>
          ))}
        </ul>
      )}
      {favourites.length > 0 && <Link to="/favoritos">Gerir favoritos</Link>}
    </section>
  );
}

export function HomePage() {
  useDocumentTitle('Início');
  const lines = useLines();
  const navigate = useNavigate();
  return (
    <div className="page home">
      <h1>{greeting(new Date())}!</h1>
      <p className="lead">Para onde vais hoje?</p>
      <SearchBox
        lines={lines.data ?? []}
        onPickLine={(id) => void navigate(`/linhas/${encodeURIComponent(id)}`)}
      />
      <Nearby />
      <Saved />
      <Link className="map-link" to="/mapa">
        <Icon name="map" />
        Ver os autocarros no mapa
      </Link>
      <p className="hint">
        As estimativas são as da Carris Metropolitana. Sem estimativa, o tempo é o do horário
        previsto.
      </p>
    </div>
  );
}
