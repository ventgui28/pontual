import type { CSSProperties } from 'react';
import { Link } from 'react-router';

import type { LineDetail } from '../../api/types';
import { DEFAULT_COLOR } from '../../lib/geo';

/** Every direction of the line with its stops, in order. */
export function Stops({ line }: { line: LineDetail }) {
  return (
    <div className="panel stops-tab">
      {line.patterns.map((pattern) => (
        <details
          key={pattern.id}
          style={{ '--line-color': line.color ?? DEFAULT_COLOR } as CSSProperties}
        >
          <summary>
            Para {pattern.headsign ?? 'destino desconhecido'} ({pattern.stops.length} paragens)
          </summary>
          <ol className="timeline">
            {pattern.stops.map((stop) => (
              <li key={`${stop.id} ${String(stop.sequence)}`}>
                <Link to={`/paragens/${encodeURIComponent(stop.id)}`}>{stop.name}</Link>
              </li>
            ))}
          </ol>
        </details>
      ))}
    </div>
  );
}
