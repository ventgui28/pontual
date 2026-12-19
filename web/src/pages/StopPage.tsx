import { useMemo } from 'react';
import { useParams } from 'react-router';

import type { Arrival, Line } from '../api/types';
import { LazyMap } from '../components/LazyMap';
import { LineBadge } from '../components/LineBadge';
import { QueryState } from '../components/QueryState';
import { useArrivals, useStop } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { lisbonTime } from '../lib/format';

function ArrivalTable({ arrivals, lines }: { arrivals: Arrival[]; lines: Line[] }) {
  const byId = new Map(lines.map((line) => [line.id, line]));
  return (
    <div className="table-scroll">
      <table>
        <caption>Próximas passagens nesta paragem</caption>
        <thead>
          <tr>
            <th scope="col">Hora</th>
            <th scope="col">Linha</th>
            <th scope="col">Destino</th>
          </tr>
        </thead>
        <tbody>
          {arrivals.map((arrival) => (
            <tr key={`${arrival.trip_id} ${arrival.scheduled_arrival}`}>
              <td>{lisbonTime(arrival.scheduled_arrival)}</td>
              <td>
                <LineBadge
                  line={
                    byId.get(arrival.line_id) ?? {
                      id: arrival.line_id,
                      color: null,
                      text_color: null,
                    }
                  }
                />
              </td>
              <td>{arrival.headsign ?? '—'}</td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}

export function StopPage() {
  const { stopId = '' } = useParams();
  const stop = useStop(stopId);
  const arrivals = useArrivals(stopId);
  useDocumentTitle(stop.data?.name ?? 'Paragem');
  const points = useMemo(() => (stop.data ? [stop.data] : []), [stop.data]);

  if (!stop.data) {
    return (
      <>
        <h1>Paragem</h1>
        <QueryState pending={stop.isPending} error={stop.error} />
      </>
    );
  }
  return (
    <>
      <h1>{stop.data.name}</h1>
      <p>
        {stop.data.municipality !== null && `${stop.data.municipality} · `}paragem {stop.data.id}
      </p>
      <h2>Linhas que passam aqui</h2>
      <ul className="badges">
        {stop.data.lines.map((line) => (
          <li key={line.id}>
            <LineBadge line={line} /> {line.long_name}
          </li>
        ))}
      </ul>
      <h2>Próximas passagens</h2>
      <p>Horário oficial. Não tem em conta atrasos.</p>
      <QueryState pending={arrivals.isPending} error={arrivals.data ? null : arrivals.error} />
      {arrivals.data?.arrivals.length === 0 && <p>Sem passagens previstas.</p>}
      {arrivals.data && arrivals.data.arrivals.length > 0 && (
        <ArrivalTable arrivals={arrivals.data.arrivals} lines={stop.data.lines} />
      )}
      <h2>Localização</h2>
      <LazyMap label={`Mapa da paragem ${stop.data.name}`} stops={points} />
    </>
  );
}
