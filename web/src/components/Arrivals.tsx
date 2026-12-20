import { useState } from 'react';
import { Link } from 'react-router';

import { useArrivals } from '../hooks/queries';
import { lisbonTime, waitText } from '../lib/format';
import { alternative, delayMinutes } from '../lib/leave';
import { QueryState } from './QueryState';

function note(minutes: number): string {
  if (minutes === 0) {
    return 'a horas';
  }
  return minutes > 0 ? `${String(minutes)} min depois` : `${String(-minutes)} min antes`;
}

/** The next buses at a stop, soonest first. The wait is the thing to read. */
export function Arrivals({ stopId, limit }: { stopId: string; limit: number }) {
  const arrivals = useArrivals(stopId);
  const [all, setAll] = useState(false);
  const found = arrivals.data?.arrivals ?? [];
  const now = arrivals.data?.generated_at ?? '';

  const late = alternative(found);
  return (
    <div className="arrivals">
      <QueryState pending={arrivals.isPending} error={arrivals.data ? null : arrivals.error} />
      {arrivals.data && arrivals.isError && (
        <p className="stale">Não foi possível atualizar. Os tempos podem estar desatualizados.</p>
      )}
      {late && (
        <p className="alternative">
          O {late.late.line_id} vem {delayMinutes(late.late)} min atrasado. Para o mesmo destino, o{' '}
          {late.other.line_id} chega antes:{' '}
          {waitText(late.other.estimated_arrival ?? late.other.scheduled_arrival, now)}.
        </p>
      )}
      {arrivals.data?.estimates_available === false && (
        <p className="hint">Sem estimativas oficiais de momento: só o horário previsto.</p>
      )}
      {arrivals.data && found.length === 0 && <p>Sem passagens previstas.</p>}
      <ul>
        {found.slice(0, all ? undefined : limit).map((arrival) => {
          const delay = delayMinutes(arrival);
          const scheduled = lisbonTime(arrival.scheduled_arrival);
          return (
            <li key={`${arrival.trip_id} ${arrival.scheduled_arrival}`}>
              <Link className="tag" to={`/linhas/${encodeURIComponent(arrival.line_id)}`}>
                {arrival.line_id}
              </Link>
              <span className="where">
                <strong>{arrival.headsign ?? 'Destino desconhecido'}</strong>
                <small>
                  {delay === null
                    ? `Horário previsto: ${scheduled}`
                    : `Estimativa oficial · previsto ${scheduled}, ${note(delay)}`}
                </small>
              </span>
              <span className="wait">
                {waitText(arrival.estimated_arrival ?? arrival.scheduled_arrival, now)}
              </span>
            </li>
          );
        })}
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
