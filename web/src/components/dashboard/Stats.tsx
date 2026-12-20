import { Link } from 'react-router';

import type { Line } from '../../api/types';
import { DEMO_HOURLY, DEMO_STATS, demoPunctuality, percent } from '../../lib/demo';
import { BarChart } from '../BarChart';
import { Icon, type IconName } from '../Icon';

interface CardProps {
  icon: IconName;
  title: string;
  hint?: string;
  value: string;
  note: string;
  trend?: 'up' | 'down';
}

function StatCard({ icon, title, hint, value, note, trend }: CardProps) {
  return (
    <section className="panel stat">
      <Icon name={icon} />
      <h2>
        {title} {hint !== undefined && <small>{hint}</small>}
      </h2>
      <p className="stat-value">{value}</p>
      <p className={trend ? 'stat-trend' : 'stat-note'}>
        {trend && <span aria-hidden="true">{trend === 'up' ? '▲' : '▼'} </span>}
        {note}
      </p>
    </section>
  );
}

const HOURS = DEMO_HOURLY.map((delay, index) => ({
  label: `${String(index + 6).padStart(2, '0')}h`,
  value: delay,
  text: `${delay.toLocaleString('pt-PT')} min`,
}));

export function HourlyChart({ title, hint }: { title: string; hint?: string }) {
  return (
    <section className="panel chart">
      <h2>
        <Icon name="chart" />
        {title} {hint !== undefined && <small>{hint}</small>}
      </h2>
      <BarChart bars={HOURS} max={8} ticks={['8 min', '6 min', '4 min', '2 min', '0 min']} />
    </section>
  );
}

/** The ten most punctual lines. */
export function Ranking({ lines }: { lines: Line[] }) {
  const best = lines
    .map((line) => ({ id: line.id, value: demoPunctuality(line.id) }))
    .sort((a, b) => b.value - a.value)
    .slice(0, 10);
  return (
    <ol className="ranking">
      {best.map(({ id, value }, index) => (
        <li key={id}>
          <span className="place">{index + 1}</span>
          <Link className="tag" to={`/linhas/${encodeURIComponent(id)}`}>
            {id}
          </Link>
          <span className="meter" aria-hidden="true">
            <span
              className={value < 80 ? 'fair' : undefined}
              style={{ width: `${String(value)}%` }}
            />
          </span>
          <span className="share">{percent(value)}</span>
        </li>
      ))}
    </ol>
  );
}

export function Stats({ active, lines }: { active: number; lines: Line[] }) {
  return (
    <div className="stats">
      <StatCard
        icon="check"
        title="Pontualidade"
        hint="(hoje)"
        value={DEMO_STATS.punctuality}
        note={DEMO_STATS.punctualityChange}
        trend="up"
      />
      <StatCard
        icon="clock"
        title="Atraso médio"
        value={DEMO_STATS.meanDelay}
        note={DEMO_STATS.meanDelayChange}
        trend="down"
      />
      <StatCard icon="bus" title="Veículos ativos" value={String(active)} note="neste momento" />
      <HourlyChart title="Atraso médio por hora" hint="(todas as linhas)" />
      <section className="panel top">
        <h2>
          <Icon name="trophy" />
          Ranking de pontualidade <small>(últimos 7 dias)</small>
        </h2>
        <Ranking lines={lines} />
      </section>
    </div>
  );
}
