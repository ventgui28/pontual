import { useState } from 'react';
import { Link } from 'react-router';

import type { Line } from '../../api/types';
import { demoPunctuality, percent } from '../../lib/demo';
import { plain } from '../../lib/format';
import { direction } from '../../lib/route';
import { Icon } from '../Icon';
import { Orders, type Order, Pager, PER_PAGE } from '../ListControls';

export function LineList({ lines, selected }: { lines: Line[]; selected: string | undefined }) {
  const [text, setText] = useState('');
  const [order, setOrder] = useState<Order>('all');
  const [page, setPage] = useState(1);

  const wanted = plain(text.trim());
  const found = lines.filter((line) => plain(`${line.id} ${line.long_name}`).includes(wanted));
  if (order !== 'all') {
    const sign = order === 'best' ? -1 : 1;
    found.sort((a, b) => sign * (demoPunctuality(a.id) - demoPunctuality(b.id)));
  }
  const pages = Math.max(1, Math.ceil(found.length / PER_PAGE));
  const current = Math.min(page, pages);
  const shown = found.slice((current - 1) * PER_PAGE, current * PER_PAGE);

  return (
    <section className="panel line-panel" aria-label="Lista de linhas">
      <label className="search">
        <Icon name="search" />
        <span className="visually-hidden">Pesquisar linha</span>
        <input
          type="search"
          placeholder="Pesquisar linha (ex.: 1720, 1601...)"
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
      <p role="status" className="visually-hidden">
        {found.length} linhas
      </p>
      {shown.length === 0 && lines.length > 0 && <p>Nenhuma linha encontrada.</p>}
      <ul className="line-rows">
        {shown.map((line) => {
          const [from, to] = direction(line, null);
          const score = demoPunctuality(line.id);
          return (
            <li key={line.id}>
              <Link
                to={`/linhas/${encodeURIComponent(line.id)}`}
                aria-current={line.id === selected ? 'page' : undefined}
              >
                <Icon name="bus" />
                <span className="tag">{line.id}</span>
                <span className="ends">{to === '—' ? from : `${from} → ${to}`}</span>
                <span className={`delay ${score < 82 ? 'very-late' : 'ok'}`}>{percent(score)}</span>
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
