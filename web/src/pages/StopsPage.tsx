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
    <div className={`lines-page stops-page${stopId === undefined ? '' : ' picked'}`}>
      <div className="lines-side">
        <h1>
          <Icon name="pin" />
          Paragens
        </h1>
        <p>Próximos autocarros em cada paragem.</p>
        <StopList selected={selected} />
        <Attribution />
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
