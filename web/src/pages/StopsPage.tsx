import { Link, useSearchParams } from 'react-router';

import { QueryState } from '../components/QueryState';
import { useStopSearch } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function StopsPage() {
  useDocumentTitle('Paragens');
  const [params, setParams] = useSearchParams();
  const q = params.get('q') ?? '';
  const found = useStopSearch(q);

  return (
    <>
      <h1>Procurar paragens</h1>
      <form
        role="search"
        onSubmit={(event) => {
          event.preventDefault();
          const value = new FormData(event.currentTarget).get('q');
          setParams(typeof value === 'string' ? { q: value.trim() } : {});
        }}
      >
        <label htmlFor="stop-search">Nome da paragem </label>
        <input
          id="stop-search"
          name="q"
          type="search"
          key={q}
          defaultValue={q}
          minLength={2}
          maxLength={100}
          required
        />{' '}
        <button type="submit">Procurar</button>
      </form>
      {q.length >= 2 && <QueryState pending={found.isPending} error={found.error} />}
      {found.data && (
        <>
          <p role="status">
            {found.data.length === 0
              ? 'Nenhuma paragem encontrada.'
              : `Paragens encontradas: ${String(found.data.length)}.`}
          </p>
          <ul>
            {found.data.map((stop) => (
              <li key={stop.id}>
                <Link to={`/paragens/${encodeURIComponent(stop.id)}`}>{stop.name}</Link>
                {stop.municipality !== null && ` · ${stop.municipality}`}
              </li>
            ))}
          </ul>
        </>
      )}
    </>
  );
}
