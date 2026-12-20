import { useMemo } from 'react';
import { Link } from 'react-router';

import type { StopDetail as Detail } from '../../api/types';
import { direction } from '../../lib/route';
import { Actions } from '../Actions';
import { Alerts } from '../Alerts';
import { Arrivals } from '../Arrivals';
import { Icon, type IconName } from '../Icon';
import { LazyMap } from '../LazyMap';
import { LeaveAssistant } from '../LeaveAssistant';

const SHOWN = 6;

function ServingLines({ stop }: { stop: Detail }) {
  return (
    <section className="panel serving">
      <h3>
        <Icon name="bus" />
        Linhas que servem esta paragem <small>({stop.lines.length})</small>
      </h3>
      <ul className="line-rows">
        {stop.lines.map((line) => {
          const [from, to] = direction(line, null);
          return (
            <li key={line.id}>
              <Link to={`/linhas/${encodeURIComponent(line.id)}`}>
                <span className="tag">{line.id}</span>
                <span className="ends">{to === '—' ? from : `${from} → ${to}`}</span>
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
    // The data does not say: better to admit it than to guess about accessibility.
    ['user', 'Acessibilidade', 'Sem informação'],
  ];
  return (
    <section className="panel facts">
      <h3>
        <Icon name="info" />
        Informações da paragem
      </h3>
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

export function StopDetail({ stop }: { stop: Detail }) {
  const points = useMemo(() => [stop], [stop]);
  const flag = useMemo(() => ({ lon: stop.lon, lat: stop.lat, text: stop.name }), [stop]);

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
          <Actions type="stop" id={stop.id} />
        </div>
        <Alerts lineIds={stop.lines.map((line) => line.id)} stopIds={[stop.id]} />
        <section className="panel" aria-labelledby="proximos">
          <h3 id="proximos">
            <Icon name="clock" />
            Próximos autocarros
          </h3>
          <Arrivals stopId={stop.id} limit={SHOWN} />
        </section>
        <LeaveAssistant stop={stop} />
      </div>
      <div className="stop-side">
        <ServingLines stop={stop} />
        <div className="panel stop-map">
          <LazyMap label={`Mapa da paragem ${stop.name}`} stops={points} flag={flag} />
        </div>
        <Facts stop={stop} />
      </div>
    </>
  );
}
