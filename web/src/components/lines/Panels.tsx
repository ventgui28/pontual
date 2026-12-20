import { useState } from 'react';
import { Link } from 'react-router';

import type { LineDetail, Pattern } from '../../api/types';
import { useArrivals } from '../../hooks/queries';
import { DEMO_HOURLY, demoLineStats, percent } from '../../lib/demo';
import { lisbonTime } from '../../lib/format';
import { direction, length } from '../../lib/route';
import { BarChart, type Bar } from '../BarChart';
import { HourlyChart } from '../dashboard/Stats';
import { Icon, type IconName } from '../Icon';
import { QueryState } from '../QueryState';

const WEEKDAYS = ['Seg', 'Ter', 'Qua', 'Qui', 'Sex', 'Sáb', 'Dom'];
const DEPARTURES = 3;

function Card({ icon, title, hint }: { icon: IconName; title: string; hint?: string }) {
  return (
    <h3>
      <Icon name={icon} />
      {title} {hint !== undefined && <small>{hint}</small>}
    </h3>
  );
}

function WeekChart({ lineId }: { lineId: string }) {
  const bars: Bar[] = demoLineStats(lineId).week.map((value, day) => ({
    label: WEEKDAYS[day] ?? '',
    value,
    text: percent(value),
    tone: value < 83 ? 'fair' : 'good',
  }));
  return (
    <section className="panel chart">
      <Card icon="calendar" title="Pontualidade por dia da semana" />
      <BarChart bars={bars} max={100} ticks={['100%', '80%', '60%', '40%', '20%', '0%']} labelled />
    </section>
  );
}

/** Minutes between consecutive departures, from the timetable. */
function frequency(times: string[]): string {
  const gaps = times
    .slice(1)
    .map((time, i) => Math.round((Date.parse(time) - Date.parse(times[i] ?? time)) / 60_000))
    .filter((gap) => gap > 0 && gap < 180)
    .sort((a, b) => a - b);
  const middle = gaps[Math.floor(gaps.length / 2)];
  return middle === undefined ? '—' : `~${String(middle)} min`;
}

interface Props {
  line: LineDetail;
  pattern: Pattern | undefined;
  onSwap: () => void;
}

function Timetable({ line, pattern, onSwap }: Props) {
  const first = pattern?.stops[0];
  const arrivals = useArrivals(first?.id ?? '');
  const [all, setAll] = useState(false);
  const [from, to] = direction(line, pattern?.headsign ?? null);
  const found = (arrivals.data?.arrivals ?? []).filter((a) => a.pattern_id === pattern?.id);
  const now = arrivals.data?.generated_at;
  const stopCount = pattern?.stops.length;
  // Measured on the drawn path: the published distances are off by a factor of 1000.
  const metres = pattern ? length(pattern.shape.coordinates) : 0;

  const wait = (time: string) => {
    const minutes =
      now === undefined ? 0 : Math.round((Date.parse(time) - Date.parse(now)) / 60000);
    if (minutes < 1) {
      return 'Agora';
    }
    return minutes < 60
      ? `${String(minutes)} min`
      : `${String(Math.floor(minutes / 60))} h ${String(minutes % 60)}`;
  };

  return (
    <>
      <section className="panel departures">
        <Card icon="bus" title="Próximas partidas" />
        <div className="ends-switch">
          <strong>{from || (first?.name ?? '—')}</strong>
          <button type="button" aria-label="Trocar sentido" onClick={onSwap}>
            <Icon name="swap" />
          </button>
          <span>{to}</span>
        </div>
        <QueryState
          pending={arrivals.isPending && first !== undefined}
          error={arrivals.data ? null : arrivals.error}
        />
        {arrivals.data && found.length === 0 && <p>Sem partidas previstas.</p>}
        <ul>
          {found.slice(0, all ? undefined : DEPARTURES).map((arrival) => (
            <li key={`${arrival.trip_id} ${arrival.scheduled_arrival}`}>
              <span className="when">{wait(arrival.scheduled_arrival)}</span>
              <span className="ends">{from || first?.name}</span>
              <span className="ends">→ {arrival.headsign ?? to}</span>
              <span className="clock">{lisbonTime(arrival.scheduled_arrival)}</span>
            </li>
          ))}
        </ul>
        {found.length > DEPARTURES && (
          <button
            type="button"
            className="see-line"
            onClick={() => {
              setAll(!all);
            }}
          >
            {all ? 'Ver menos' : 'Ver todas as partidas'}
            <Icon name="arrow" />
          </button>
        )}
        {first && (
          <Link className="stop-link" to={`/paragens/${encodeURIComponent(first.id)}`}>
            Horário oficial na paragem {first.name}
          </Link>
        )}
      </section>
      <section className="panel facts">
        <Card icon="info" title="Informação da linha" />
        <dl>
          <div>
            <Icon name="user" />
            <dt>Operador</dt>
            <dd>Carris Metropolitana</dd>
          </div>
          <div>
            <Icon name="ruler" />
            <dt>Extensão (aprox.)</dt>
            <dd>
              {metres === 0
                ? '—'
                : `${(metres / 1000).toLocaleString('pt-PT', { maximumFractionDigits: 1 })} km`}
            </dd>
          </div>
          <div>
            <Icon name="pin" />
            <dt>N.º de paragens</dt>
            <dd>{stopCount ?? '—'}</dd>
          </div>
          <div>
            <Icon name="clock" />
            <dt>Tempo de percurso (médio, ilustrativo)</dt>
            <dd>~{demoLineStats(line.id).duration} min</dd>
          </div>
          <div>
            <Icon name="clock" />
            <dt>Frequência (próximas partidas)</dt>
            <dd>{frequency(found.map((a) => a.scheduled_arrival))}</dd>
          </div>
        </dl>
      </section>
    </>
  );
}

export function Overview({ line, pattern, onSwap }: Props) {
  const stats = demoLineStats(line.id);
  return (
    <div className="overview">
      <section className="panel kpi punctuality">
        <Card icon="check" title="Pontualidade" hint="(últimos 7 dias)" />
        <div
          className="ring"
          style={{
            background: `conic-gradient(var(--ok) ${String(stats.punctuality)}%, var(--tint) 0)`,
          }}
        >
          <span>{percent(stats.punctuality)}</span>
        </div>
        <p className="change">
          <strong>▲ +2,1 pp</strong>
          vs. semana anterior
        </p>
      </section>
      <section className="panel kpi">
        <Card icon="clock" title="Atraso médio" />
        <p className="big">{stats.meanDelay} min</p>
        <p className="change">
          <strong>▼ -0,6 min</strong>
          vs. semana anterior
        </p>
      </section>
      <section className="panel kpi">
        <Card icon="bus" title="Viagens analisadas" />
        <p className="big">{stats.trips}</p>
        <p>(últimos 7 dias)</p>
      </section>
      <section className="panel kpi">
        <Card icon="target" title="Previsão" hint="(média)" />
        <p className="big">±3,1 min</p>
        <p>Erro médio da previsão</p>
      </section>
      <WeekChart lineId={line.id} />
      <HourlyChart title="Atraso médio por hora" />
      <Timetable key={pattern?.id} line={line} pattern={pattern} onSwap={onSwap} />
    </div>
  );
}

export function History({ lineId }: { lineId: string }) {
  return (
    <div className="history">
      <WeekChart lineId={lineId} />
      <HourlyChart title="Atraso médio por hora" />
    </div>
  );
}

export function Forecast() {
  const worst = Math.max(...DEMO_HOURLY).toLocaleString('pt-PT');
  return (
    <div className="panel forecast">
      <Card icon="trend" title="Previsão de atrasos" />
      <p>
        A previsão ainda não está disponível. Com os valores ilustrativos, a hora com mais atraso
        seria as 08h, com {worst} min em média.
      </p>
    </div>
  );
}
