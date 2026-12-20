import { useParams } from 'react-router';

import { Attribution } from '../components/Attribution';
import { Icon } from '../components/Icon';
import { QueryState } from '../components/QueryState';
import { StopDetail } from '../components/stops/StopDetail';
import { StopList } from '../components/stops/StopList';
import { useStop, useStopList } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function StopsPage() {
  const { stopId } = useParams();
  const first = useStopList('');
  const selected = stopId ?? first.data?.[0]?.id;
  const stop = useStop(selected ?? '');
  useDocumentTitle(stopId === undefined ? 'Paragens' : (stop.data?.name ?? 'Paragem'));

  return (
    <div className="lines-page stops-page">
      <div className="lines-side">
        <h1>
          <Icon name="pin" />
          Paragens
        </h1>
        <p>
          Consulta as paragens da Carris Metropolitana, vê os próximos autocarros e analisa a sua
          pontualidade.
        </p>
        <StopList selected={selected} />
        <Attribution />
        <p className="demo-note">
          <Icon name="info" />
          Dados ilustrativos: pontualidade, atrasos e passagens analisadas.
        </p>
      </div>
      {stop.data ? (
        <StopDetail key={stop.data.id} stop={stop.data} />
      ) : (
        <div className="stop-main">
          <QueryState
            pending={first.isPending || (selected !== undefined && stop.isPending)}
            error={stop.error ?? first.error}
          />
        </div>
      )}
    </div>
  );
}
