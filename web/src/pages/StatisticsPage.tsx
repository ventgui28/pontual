import { useState } from 'react';
import { Link } from 'react-router';

import type { Stats } from '../api/types';
import { Attribution } from '../components/Attribution';
import { hourLabel, StatsTable } from '../components/Punctuality';
import { QueryState } from '../components/QueryState';
import { useStats } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { since } from '../lib/format';

const SHOWN = 10;
const PERIODS = [7, 30, 90];

const lineLink = (id: string) => <Link to={`/linhas/${encodeURIComponent(id)}`}>{id}</Link>;

const dayLabel = (key: string) => key.split('-').reverse().join('/');

function byPunctuality(rows: Stats['rows']): Stats['rows'] {
  return [...rows].sort((a, b) => b.pct_on_time - a.pct_on_time || a.avg_delay_s - b.avg_delay_s);
}

export function StatisticsPage() {
  useDocumentTitle('Estatísticas');
  const [days, setDays] = useState(7);
  const query = `?from=${since(days)}`;
  const lines = useStats(`/stats/lines${query}`);
  const towns = useStats(`/stats/municipalities${query}`);
  const hours = useStats(`/stats/hours${query}`);
  const history = useStats(`/stats/days${query}`);
  const ranked = byPunctuality(lines.data?.rows ?? []);
  const worst = ranked.slice(SHOWN).slice(-SHOWN).reverse();

  return (
    <div className="page statistics">
      <h1>Estatísticas</h1>
      <div className="segmented" role="group" aria-label="Período">
        {PERIODS.map((value) => (
          <button
            key={value}
            type="button"
            aria-pressed={days === value}
            onClick={() => {
              setDays(value);
            }}
          >
            {value} dias
          </button>
        ))}
      </div>
      {!lines.data && <QueryState pending={lines.isPending} error={lines.error} />}
      {lines.data && (
        <p className="hint">
          {lines.data.passages.toLocaleString('pt-PT')} passagens observadas no período. “A horas” é
          entre 1 minuto adiantado e 5 minutos atrasado. Só aparece o que tem pelo menos{' '}
          {lines.data.min_samples} passagens.
        </p>
      )}
      {lines.data && ranked.length === 0 && (
        <section className="panel">
          <h2>Ainda sem dados suficientes</h2>
          <p>
            O Pontual calcula os atrasos enquanto está a correr. Volta quando houver mais passagens.
          </p>
        </section>
      )}
      {ranked.length > 0 && (
        <section className="panel">
          <h2>Linhas</h2>
          <StatsTable
            caption="Linhas mais pontuais"
            first="Linha"
            rows={ranked.slice(0, SHOWN)}
            label={lineLink}
          />
          {worst.length > 0 && (
            <StatsTable
              caption="Linhas menos pontuais"
              first="Linha"
              rows={worst}
              label={lineLink}
            />
          )}
        </section>
      )}
      {towns.data && towns.data.rows.length > 0 && (
        <section className="panel">
          <StatsTable
            caption="Por município"
            first="Município"
            rows={byPunctuality(towns.data.rows)}
          />
        </section>
      )}
      {hours.data && hours.data.rows.length > 0 && (
        <section className="panel">
          <StatsTable
            caption="Por hora do dia"
            first="Hora"
            rows={hours.data.rows}
            label={hourLabel}
          />
        </section>
      )}
      {history.data && history.data.rows.length > 0 && (
        <section className="panel">
          <StatsTable
            caption="Evolução por dia"
            first="Dia"
            rows={history.data.rows}
            label={dayLabel}
          />
        </section>
      )}
      <Attribution />
    </div>
  );
}
