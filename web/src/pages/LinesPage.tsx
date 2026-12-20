import { useParams } from 'react-router';

import { Attribution } from '../components/Attribution';
import { Icon } from '../components/Icon';
import { LineDetail } from '../components/lines/LineDetail';
import { LineList } from '../components/lines/LineList';
import { QueryState } from '../components/QueryState';
import { useLine, useLines } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function LinesPage() {
  const { lineId } = useParams();
  const lines = useLines();
  const selected = lineId ?? lines.data?.[0]?.id;
  const line = useLine(selected ?? null);
  useDocumentTitle(lineId === undefined ? 'Linhas' : `Linha ${lineId}`);

  return (
    <div className={lineId === undefined ? 'lines-page' : 'lines-page picked'}>
      <div className="lines-side">
        <h1>
          <Icon name="bus" />
          Linhas
        </h1>
        <p>Partidas, horários, percurso e paragens de cada linha.</p>
        <LineList lines={lines.data ?? []} selected={selected} />
        <Attribution />
      </div>
      <div className="lines-main">
        {line.data ? (
          <LineDetail key={line.data.id} line={line.data} />
        ) : (
          <QueryState
            pending={lines.isPending || (selected !== undefined && line.isPending)}
            error={line.error ?? lines.error}
          />
        )}
      </div>
    </div>
  );
}
