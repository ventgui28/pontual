import { useMemo, useState } from 'react';
import { Link } from 'react-router';

import type { StopDetail as Detail } from '../../api/types';
import { useArrivals } from '../../hooks/queries';
import { DEMO_HOURLY, demoLineStats, demoPunctuality, percent, tone } from '../../lib/demo';
import { lisbonTime } from '../../lib/format';
import { direction } from '../../lib/route';
import { Actions } from '../Actions';
import { BarChart, type Bar } from '../BarChart';
import { Icon, type IconName } from '../Icon';
import { LazyMap } from '../LazyMap';
import { QueryState } from '../QueryState';

const SHOWN = 4;

function Title({ icon, title, hint }: { icon: IconName; title: string; hint?: string }) {
  return (
    <h3>
      <Icon name={icon} />
      {title} {hint !== undefined && <small>{hint}</small>}
    </h3>
  );
}

function Arrivals({ stop }: { stop: Detail }) {
  const arrivals = useArrivals(stop.id);
  const [all, setAll] = useState(false);
  const byId = new Map(stop.lines.map((line) => [line.id, line]));
  const found = arrivals.data?.arrivals ?? [];
  const now = Date.parse(arrivals.data?.generated_at ?? '');

  return (
    <section className="panel arrivals">
      <Title icon="bus" title="Próximos autocarros nesta paragem" hint="(horário oficial)" />
      <QueryState pending={arrivals.isPending} error={arrivals.data ? null : arrivals.error} />
      {arrivals.data && found.length === 0 && <p>Sem passagens previstas.</p>}
      <ul>
        {found.slice(0, all ? undefined : SHOWN).map((arrival) => {
          const [from, to] = direction(byId.get(arrival.line_id), arrival.headsign);
          const minutes = Math.round((Date.parse(arrival.scheduled_arrival) - now) / 60_000);
          return (
            <li key={`${arrival.trip_id} ${arrival.scheduled_arrival}`}>
              <Icon name="pin" />
              <Link className="tag" to={`/linhas/${encodeURIComponent(arrival.line_id)}`}>
                {arrival.line_id}
              </Link>
              <span className="ends">
                {from !== '' && `${from} → `}
                {to}
              </span>
              <span className="clock">{lisbonTime(arrival.scheduled_arrival)}</span>
              <span className="delay ok">
                {minutes < 1 ? 'Agora' : minutes < 60 ? `≈ ${String(minutes)} min` : '> 1 h'}
              </span>
            </li>
          );
        })}
      </ul>
      {found.length > SHOWN && (
        <button
          type="button"
          className="more"
          onClick={() => {
            setAll(!all);
          }}
        >
          {all ? 'Ver menos' : 'Ver todas as passagens'}
        </button>
      )}
    </section>
  );
}

function HourChart({ stopId }: { stopId: string }) {
  const base = demoPunctuality(stopId);
  const bars: Bar[] = DEMO_HOURLY.map((delay, index) => {
    const value = Math.min(98, Math.max(30, base - (delay - 1.8) * 12));
    return {
      label: `${String(index + 6).padStart(2, '0')}h`,
      value,
      text: percent(value),
      tone: value < 65 ? 'fair' : 'good',
    };
  });
  return (
    <section className="panel chart">
      <Title icon="chart" title="Pontualidade por hora" hint="(últimos 7 dias)" />
      <BarChart bars={bars} max={100} ticks={['100%', '80%', '60%', '40%', '20%', '0%']} />
    </section>
  );
}

function ServingLines({ stop }: { stop: Detail }) {
  return (
    <section className="panel serving">
      <Title
        icon="bus"
        title="Linhas que servem esta paragem"
        hint={`(${String(stop.lines.length)})`}
      />
      <ul className="line-rows">
        {stop.lines.map((line) => {
          const [from, to] = direction(line, null);
          const score = demoPunctuality(line.id);
          return (
            <li key={line.id}>
              <Link to={`/linhas/${encodeURIComponent(line.id)}`}>
                <span className="tag">{line.id}</span>
                <span className="ends">{to === '—' ? from : `${from} → ${to}`}</span>
                <span className={`delay ${tone(score)}`}>{percent(score)}</span>
                <Icon name="chevron" />
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}

function Facts({ stop }: { stop: Detail }) {
  const facts: [IconName, string, string][] = [
    ['pin', 'Localização', stop.municipality ?? '—'],
    ['info', 'Cód. da paragem', stop.id],
    ['bus', 'Linhas', String(stop.lines.length)],
    // The data does not say: better to admit it than to guess about accessibility.
    ['user', 'Acessibilidade', 'Sem informação'],
    ['map', 'Abrigo', 'Sem informação'],
  ];
  return (
    <section className="panel facts">
      <Title icon="info" title="Informações da paragem" />
      <dl>
        {facts.map(([icon, term, value]) => (
          <div key={term}>
            <Icon name={icon} />
            <dt>{term}</dt>
            <dd>{value}</dd>
          </div>
        ))}
      </dl>
    </section>
  );
}

const TABS = [
  { id: 'overview', icon: 'bus' },
  { id: 'lines', icon: 'bus' },
  { id: 'history', icon: 'clock' },
  { id: 'forecast', icon: 'trend' },
] as const;

type Tab = (typeof TABS)[number]['id'];

export function StopDetail({ stop }: { stop: Detail }) {
  const [tab, setTab] = useState<Tab>('overview');
  const stats = demoLineStats(stop.id);
  const points = useMemo(() => [stop], [stop]);
  const flag = useMemo(() => ({ lon: stop.lon, lat: stop.lat, text: stop.name }), [stop]);
  const labels: Record<Tab, string> = {
    overview: 'Visão geral',
    lines: `Linhas (${String(stop.lines.length)})`,
    history: 'Histórico',
    forecast: 'Previsão',
  };

  return (
    <>
      <div className="stop-main">
        <div className="line-head">
          <div>
            <h2>
              <Icon name="pin" />
              {stop.name}
            </h2>
            <p>
              {stop.municipality !== null && `${stop.municipality} · `}ID: {stop.id}
            </p>
          </div>
          <Actions storageKey="pontual-favourite-stops" id={stop.id} />
        </div>
        <div className="tabs four" role="tablist" aria-label="Informação da paragem">
          {TABS.map((item) => (
            <button
              key={item.id}
              type="button"
              role="tab"
              aria-selected={tab === item.id}
              onClick={() => {
                setTab(item.id);
              }}
            >
              <Icon name={item.icon} />
              {labels[item.id]}
            </button>
          ))}
        </div>
        <div className="stop-body" role="tabpanel">
          {tab === 'overview' && (
            <>
              <div className="stop-kpis">
                <section className="panel kpi punctuality">
                  <Title icon="check" title="Pontualidade" hint="(últimos 7 dias)" />
                  <div
                    className="ring"
                    style={{
                      background: `conic-gradient(var(--ok) ${String(stats.punctuality)}%, var(--tint) 0)`,
                    }}
                  >
                    <span>{percent(stats.punctuality)}</span>
                  </div>
                  <p className="change">
                    <strong>▲ +1,8 pp</strong>
                    vs. semana anterior
                  </p>
                </section>
                <section className="panel kpi">
                  <Title icon="clock" title="Atraso médio" />
                  <p className="big">{stats.meanDelay} min</p>
                  <p className="change">
                    <strong>▼ -0,7 min</strong>
                    vs. semana anterior
                  </p>
                </section>
                <section className="panel kpi">
                  <Title icon="bus" title="Passagens analisadas" />
                  <p className="big">{stats.trips}</p>
                  <p>(últimos 7 dias)</p>
                </section>
              </div>
              <Arrivals stop={stop} />
              <HourChart stopId={stop.id} />
            </>
          )}
          {tab === 'lines' && <ServingLines stop={stop} />}
          {tab === 'history' && <HourChart stopId={stop.id} />}
          {tab === 'forecast' && (
            <div className="panel forecast">
              <Title icon="trend" title="Previsão de atrasos" />
              <p>A previsão ainda não está disponível.</p>
            </div>
          )}
        </div>
      </div>
      <div className="stop-side">
        <div className="panel stop-map">
          <LazyMap label={`Mapa da paragem ${stop.name}`} stops={points} flag={flag} />
        </div>
        <ServingLines stop={stop} />
        <Facts stop={stop} />
      </div>
    </>
  );
}
