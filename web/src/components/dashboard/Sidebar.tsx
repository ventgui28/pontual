import { Link } from 'react-router';

import type { Line, Pattern, Vehicle } from '../../api/types';
import { useArrivals } from '../../hooks/queries';
import { ageText } from '../../lib/format';
import { delayMinutes } from '../../lib/leave';
import { direction, nextStop } from '../../lib/route';
import { Icon } from '../Icon';
import { SearchBox } from '../SearchBox';

const SHOWN = 40;

export type View = 'map' | 'list';

const VIEWS = [
  ['map', 'Mapa'],
  ['list', 'Lista'],
] as const;

interface Props {
  lines: Line[];
  lineId: string | null;
  vehicles: Vehicle[];
  selected: Vehicle | undefined;
  pattern: Pattern | undefined;
  generatedAt: string | undefined;
  view: View;
  onView: (view: View) => void;
  onPickLine: (id: string | null) => void;
  onSelect: (id: string) => void;
}

function Ends({ ends: [from, to] }: { ends: [string, string] }) {
  return (
    <span className="ends">
      {from !== '' && `${from} → `}
      {to}
    </span>
  );
}

interface DetailProps {
  vehicle: Vehicle;
  line: Line | undefined;
  pattern: Pattern | undefined;
  generatedAt: string | undefined;
}

function Detail({ vehicle, line, pattern, generatedAt }: DetailProps) {
  const next = nextStop(pattern, vehicle);
  const arrivals = useArrivals(next?.id ?? '');
  const arrival = arrivals.data?.arrivals.find((a) => a.trip_id === vehicle.trip_id);
  const delay = arrival ? delayMinutes(arrival) : null;
  const age =
    generatedAt === undefined
      ? null
      : Math.max(0, Math.round((Date.parse(generatedAt) - Date.parse(vehicle.observed_at)) / 1000));
  return (
    <section className="detail" aria-label="Autocarro selecionado">
      <h2>
        <span className="tag">{vehicle.line_id ?? '—'}</span>
        <Ends ends={direction(line, vehicle.headsign)} />
      </h2>
      <div className="detail-body">
        <span className="bus-dot big">
          <Icon name="bus" />
        </span>
        <dl>
          <div>
            <Icon name="clock" />
            <dt>Atraso:</dt>
            <dd>
              {delay === null
                ? 'Sem estimativa oficial'
                : delay === 0
                  ? 'A horas (estimativa)'
                  : `${String(Math.abs(delay))} min ${delay > 0 ? 'atrasado' : 'adiantado'} (estimativa)`}
            </dd>
          </div>
          <div>
            <Icon name="pin" />
            <dt>Próxima paragem:</dt>
            <dd>{next?.name ?? '—'}</dd>
          </div>
          <div>
            <Icon name="gauge" />
            <dt>Velocidade:</dt>
            <dd>
              {vehicle.speed_kmh === null ? '—' : `${String(Math.round(vehicle.speed_kmh))} km/h`}
            </dd>
          </div>
          <div>
            <Icon name="refresh" />
            <dt>Última atualização:</dt>
            <dd>{age === null ? '—' : `há ${ageText(age)}`}</dd>
          </div>
        </dl>
      </div>
      {vehicle.line_id !== null && (
        <Link className="see-line" to={`/linhas/${encodeURIComponent(vehicle.line_id)}`}>
          Ver linha {vehicle.line_id}
          <Icon name="arrow" />
        </Link>
      )}
    </section>
  );
}

export function Sidebar(props: Props) {
  const { lines, lineId, vehicles, selected, view } = props;
  const byId = new Map(lines.map((line) => [line.id, line]));
  return (
    <aside className="sidebar" aria-label="Autocarros">
      <SearchBox lines={lines} onPickLine={props.onPickLine} />
      <div className="segmented" role="group" aria-label="Vista">
        {VIEWS.map(([value, label]) => (
          <button
            key={value}
            type="button"
            aria-pressed={view === value}
            onClick={() => {
              props.onView(value);
            }}
          >
            <Icon name={value} />
            {label}
          </button>
        ))}
      </div>
      <label className="line-filter">
        Linha
        <select
          value={lineId ?? ''}
          onChange={(event) => {
            props.onPickLine(event.target.value === '' ? null : event.target.value);
          }}
        >
          <option value="">Todas as linhas</option>
          {lines.map((line) => (
            <option key={line.id} value={line.id}>
              {line.id} · {line.long_name}
            </option>
          ))}
        </select>
      </label>
      <p className="running">
        <span aria-hidden="true" />
        <strong>Veículos em circulação</strong> ({vehicles.length})
      </p>
      <ul className="vehicle-list">
        {vehicles.slice(0, SHOWN).map((vehicle) => (
          <li key={vehicle.vehicle_id}>
            <button
              type="button"
              aria-current={vehicle.vehicle_id === selected?.vehicle_id}
              onClick={() => {
                props.onSelect(vehicle.vehicle_id);
              }}
            >
              <span className="bus-dot">
                <Icon name="bus" />
              </span>
              <span className="tag">{vehicle.line_id ?? '—'}</span>
              <Ends ends={direction(byId.get(vehicle.line_id ?? ''), vehicle.headsign)} />
              <Icon name="chevron" />
            </button>
          </li>
        ))}
      </ul>
      {selected && (
        <Detail
          vehicle={selected}
          line={byId.get(selected.line_id ?? '')}
          pattern={props.pattern}
          generatedAt={props.generatedAt}
        />
      )}
    </aside>
  );
}
