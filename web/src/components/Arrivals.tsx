import { useState } from 'react';
import { Link } from 'react-router';

import { useArrivals } from '../hooks/queries';
import { lisbonTime, waitText } from '../lib/format';
import { QueryState } from './QueryState';

/** The next buses at a stop, soonest first. The wait is the thing to read. */
export function Arrivals({ stopId, limit }: { stopId: string; limit: number }) {
  const arrivals = useArrivals(stopId);
  const [all, setAll] = useState(false);
  const found = arrivals.data?.arrivals ?? [];
  const now = arrivals.data?.generated_at ?? '';

  return (
    <div className="arrivals">
      <QueryState pending={arrivals.isPending} error={arrivals.data ? null : arrivals.error} />
      {arrivals.data && arrivals.isError && (
        <p className="stale">Não foi possível atualizar. Os tempos podem estar desatualizados.</p>
      )}
      {arrivals.data && found.length === 0 && <p>Sem passagens previstas.</p>}
      <ul>
        {found.slice(0, all ? undefined : limit).map((arrival) => (
          <li key={`${arrival.trip_id} ${arrival.scheduled_arrival}`}>
            <Link className="tag" to={`/linhas/${encodeURIComponent(arrival.line_id)}`}>
              {arrival.line_id}
            </Link>
            <span className="where">
              <strong>{arrival.headsign ?? 'Destino desconhecido'}</strong>
              <small>Previsto às {lisbonTime(arrival.scheduled_arrival)}</small>
            </span>
            <span className="wait">{waitText(arrival.scheduled_arrival, now)}</span>
          </li>
        ))}
      </ul>
      {found.length > limit && (
        <button
          type="button"
          className="more"
          onClick={() => {
            setAll(!all);
          }}
        >
          {all ? 'Ver menos' : 'Ver mais passagens'}
        </button>
      )}
    </div>
  );
}
