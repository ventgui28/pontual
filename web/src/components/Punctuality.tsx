import { useStats } from '../hooks/queries';
import type { Stats } from '../api/types';
import { delayText } from '../lib/format';
import { QueryState } from './QueryState';

interface TableProps {
  caption: string;
  /** Heading of the first column. */
  first: string;
  rows: Stats['rows'];
  label?: (key: string) => React.ReactNode;
}

/** The numbers are written out; the bar only repeats them. */
export function StatsTable({ caption, first, rows, label = (key) => key }: TableProps) {
  return (
    <table className="stats">
      <caption>{caption}</caption>
      <thead>
        <tr>
          <th scope="col">{first}</th>
          <th scope="col">A horas</th>
          <th scope="col">Atraso médio</th>
          <th scope="col">Passagens</th>
        </tr>
      </thead>
      <tbody>
        {rows.map((row) => (
          <tr key={row.key}>
            <th scope="row">{label(row.key)}</th>
            <td>
              <meter min={0} max={100} value={row.pct_on_time} aria-hidden="true" />
              {Math.round(row.pct_on_time)}%
            </td>
            <td>{delayText(row.avg_delay_s)}</td>
            <td>{row.n.toLocaleString('pt-PT')}</td>
          </tr>
        ))}
      </tbody>
    </table>
  );
}

export const hourLabel = (key: string) => `${key}h`;

/** The usual punctuality by hour, for one line or one stop. */
export function HourlyPunctuality({ path }: { path: string }) {
  const stats = useStats(path);
  if (!stats.data) {
    return <QueryState pending={stats.isPending} error={stats.error} />;
  }
  return stats.data.rows.length === 0 ? (
    <p>
      Ainda sem dados suficientes: são precisas pelo menos {stats.data.min_samples} passagens na
      mesma hora do dia.
    </p>
  ) : (
    <StatsTable
      caption="Últimos 30 dias, por hora do horário previsto"
      first="Hora"
      rows={stats.data.rows}
      label={hourLabel}
    />
  );
}
