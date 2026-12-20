import { useState } from 'react';
import { Link } from 'react-router';

import type { Line } from '../api/types';
import { useStopSearch } from '../hooks/queries';
import { useDebounced } from '../hooks/useDebounced';
import { plain } from '../lib/format';
import { DEFAULT_COLOR } from '../lib/geo';
import { Icon } from './Icon';

const MAX_RESULTS = 5;

interface Props {
  lines: Line[];
  onPickLine: (id: string) => void;
}

export function SearchBox({ lines, onPickLine }: Props) {
  const [text, setText] = useState('');
  const query = text.trim();
  const stops = useStopSearch(useDebounced(query, 300));

  const wanted = plain(query);
  const foundLines =
    wanted === ''
      ? []
      : lines
          .filter((line) => plain(`${line.id} ${line.long_name}`).includes(wanted))
          .slice(0, MAX_RESULTS);
  const foundStops = query.length < 2 ? [] : (stops.data ?? []).slice(0, MAX_RESULTS);
  const count = foundLines.length + foundStops.length;

  return (
    <search
      className="search"
      onKeyDown={(event) => {
        if (event.key === 'Escape') {
          setText('');
        }
      }}
    >
      <Icon name="search" />
      <input
        type="search"
        aria-label="Procurar linha ou paragem"
        placeholder="Pesquisar linha ou paragem..."
        value={text}
        onChange={(event) => {
          setText(event.target.value);
        }}
      />
      <p role="status" className="visually-hidden">
        {query === '' ? '' : `${String(count)} resultados`}
      </p>
      {query !== '' && (
        <ul className="results">
          {foundLines.map((line) => (
            <li key={`line-${line.id}`}>
              <button
                type="button"
                onClick={() => {
                  setText('');
                  onPickLine(line.id);
                }}
              >
                <span
                  className="badge"
                  style={{
                    backgroundColor: line.color ?? DEFAULT_COLOR,
                    color: line.text_color ?? '#ffffff',
                  }}
                >
                  {line.id}
                </span>{' '}
                {line.long_name}
              </button>
            </li>
          ))}
          {foundStops.map((stop) => (
            <li key={`stop-${stop.id}`}>
              <Link to={`/paragens/${encodeURIComponent(stop.id)}`}>
                <span className="kind">Paragem</span> {stop.name}{' '}
                <span className="kind">n.º {stop.id}</span>
              </Link>
            </li>
          ))}
          {count === 0 && (
            <li className="empty">
              Sem resultados. Experimente o número da linha ou o nome da rua.
            </li>
          )}
        </ul>
      )}
    </search>
  );
}
