import { useState } from 'react';
import { Link } from 'react-router';

import { useStopList } from '../../hooks/queries';
import { useDebounced } from '../../hooks/useDebounced';
import { demoPunctuality, percent, tone } from '../../lib/demo';
import { Icon } from '../Icon';
import { Orders, type Order, Pager, PER_PAGE } from '../ListControls';
import { QueryState } from '../QueryState';

export function StopList({ selected }: { selected: string | undefined }) {
  const [text, setText] = useState('');
  const [order, setOrder] = useState<Order>('all');
  const [page, setPage] = useState(1);
  const query = text.trim();
  const found = useStopList(useDebounced(query, 300));

  const stops = [...(found.data ?? [])];
  if (order !== 'all') {
    const sign = order === 'best' ? -1 : 1;
    stops.sort((a, b) => sign * (demoPunctuality(a.id) - demoPunctuality(b.id)));
  }
  const pages = Math.max(1, Math.ceil(stops.length / PER_PAGE));
  const current = Math.min(page, pages);

  return (
    <section className="panel line-panel" aria-label="Lista de paragens">
      <label className="search">
        <Icon name="search" />
        <span className="visually-hidden">Pesquisar paragem</span>
        <input
          type="search"
          placeholder="Pesquisar paragem (ex.: Sr. Roubado, 110203...)"
          maxLength={100}
          value={text}
          onChange={(event) => {
            setText(event.target.value);
            setPage(1);
          }}
        />
      </label>
      <Orders
        value={order}
        onChange={(value) => {
          setOrder(value);
          setPage(1);
        }}
      />
      {/^\d{5,}$/.test(query) && <Link to={`/paragens/${query}`}>Abrir a paragem n.º {query}</Link>}
      <QueryState pending={found.isPending} error={found.error} />
      {found.data && (
        <p role="status" className="visually-hidden">
          {stops.length === 0 ? 'Nenhuma paragem encontrada.' : `${String(stops.length)} paragens`}
        </p>
      )}
      {found.data && stops.length === 0 && <p aria-hidden="true">Nenhuma paragem encontrada.</p>}
      <ul className="line-rows">
        {stops.slice((current - 1) * PER_PAGE, current * PER_PAGE).map((stop) => {
          const score = demoPunctuality(stop.id);
          return (
            <li key={stop.id}>
              <Link
                to={`/paragens/${encodeURIComponent(stop.id)}`}
                aria-current={stop.id === selected ? 'page' : undefined}
              >
                <Icon name="pin" />
                <span className="ends stop-name">
                  <strong>{stop.name}</strong>
                  <small>
                    {stop.municipality} · n.º {stop.id}
                  </small>
                </span>
                <span className={`delay ${tone(score)}`}>{percent(score)}</span>
                <Icon name="chevron" />
              </Link>
            </li>
          );
        })}
      </ul>
      <Pager page={current} pages={pages} onPage={setPage} />
    </section>
  );
}
