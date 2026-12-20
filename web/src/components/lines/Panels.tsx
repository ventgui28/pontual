import { useState } from 'react';
import { Link } from 'react-router';

import type { LineDetail, Pattern } from '../../api/types';
import { useArrivals, useVehicles } from '../../hooks/queries';
import { lisbonTime, waitText, since } from '../../lib/format';
import { direction, length } from '../../lib/route';
import { Alerts } from '../Alerts';
import { Icon, type IconName } from '../Icon';
import { HourlyPunctuality } from '../Punctuality';
import { QueryState } from '../QueryState';

const DEPARTURES = 5;

function Card({ icon, title, hint }: { icon: IconName; title: string; hint?: string }) {
  return (
    <h3>
      <Icon name={icon} />
      {title} {hint !== undefined && <small>{hint}</small>}
    </h3>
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

/** What can be said about the service now: how many of its buses are reporting. */
function Service({ lineId }: { lineId: string }) {
  const vehicles = useVehicles(lineId);
  const count = vehicles.data?.vehicles.length ?? 0;
  const age = vehicles.data?.data_age_s;
  let text = 'A verificar…';
  if (vehicles.isError || age === null || (age ?? 0) > 60) {
    text = 'Sem dados ao vivo atualizados.';
  } else if (vehicles.data) {
    text =
      count === 1
        ? '1 autocarro em circulação agora'
        : `${String(count)} autocarros em circulação agora`;
  }
  return (
    <div className="service">
      <p role="status">
        <strong>{text}</strong>
      </p>
      <Alerts lineIds={[lineId]} none="Sem avisos de serviço para esta linha." />
    </div>
  );
}

interface Props {
  line: LineDetail;
  pattern: Pattern | undefined;
  onSwap: () => void;
}

export function Departures({ line, pattern, onSwap }: Props) {
  const first = pattern?.stops[0];
  const arrivals = useArrivals(first?.id ?? '');
  const [all, setAll] = useState(false);
  const [from, to] = direction(line, pattern?.headsign ?? null);
  const found = (arrivals.data?.arrivals ?? []).filter((a) => a.pattern_id === pattern?.id);
  const now = arrivals.data?.generated_at ?? '';
  const stopCount = pattern?.stops.length;
  // Measured on the drawn path: stored distances may be off by a factor of 1000 until reloaded.
  const metres = pattern ? length(pattern.shape.coordinates) : 0;

  return (
    <div className="overview">
      <Service lineId={line.id} />
      <section className="panel departures">
        <Card icon="bus" title="Próximas partidas" hint="(horário previsto)" />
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
              <span className="when">{waitText(arrival.scheduled_arrival, now)}</span>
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
            {all ? 'Ver menos' : 'Ver o horário completo'}
            <Icon name="arrow" />
          </button>
        )}
        {first && (
          <Link className="stop-link" to={`/paragens/${encodeURIComponent(first.id)}`}>
            Ver a paragem de partida: {first.name}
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
            <dt>Frequência (próximas partidas)</dt>
            <dd>{frequency(found.map((a) => a.scheduled_arrival))}</dd>
          </div>
        </dl>
      </section>
    </div>
  );
}

export function Punctuality({ lineId }: { lineId: string }) {
  return (
    <div className="panel">
      <Card icon="chart" title="Pontualidade" />
      <HourlyPunctuality
        path={`/stats/lines/${encodeURIComponent(lineId)}/hourly?from=${since(30)}`}
      />
    </div>
  );
}
