import { useState } from 'react';
import { Link } from 'react-router';

import type { Line, Stop } from '../api/types';
import { Attribution } from '../components/Attribution';
import { Icon, type IconName } from '../components/Icon';
import { QueryState } from '../components/QueryState';
import { useLines, useStopList } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { percent, tone } from '../lib/demo';
import { DAYS, HOURS, heat, heatLevel, type Kind, order, rank, type Ranked } from '../lib/rankings';
import { direction } from '../lib/route';

const PERIODS = [
  ['7', '7 dias'],
  ['30', '30 dias'],
  ['90', '90 dias'],
  ['custom', 'Personalizado'],
] as const;

const KINDS: { id: Kind; icon: IconName; label: string; title: string }[] = [
  { id: 'lines', icon: 'bus', label: 'Linhas (pontualidade)', title: 'Ranking de linhas' },
  { id: 'stops', icon: 'pin', label: 'Paragens (pontualidade)', title: 'Ranking de paragens' },
  { id: 'delay', icon: 'clock', label: 'Atraso médio', title: 'Linhas com menor atraso' },
  { id: 'better', icon: 'trend', label: 'Maior melhoria', title: 'Linhas que mais melhoraram' },
  { id: 'worse', icon: 'alert', label: 'Maior agravamento', title: 'Linhas que mais pioraram' },
];

interface Filters {
  line: string;
  zone: string;
  day: string;
  hour: string;
}

const NO_FILTERS: Filters = { line: '', zone: '', day: '', hour: '' };

const minutes = (value: number) =>
  `+${value.toLocaleString('pt-PT', { minimumFractionDigits: 1, maximumFractionDigits: 1 })} min`;

const points = (value: number) =>
  `${value > 0 ? '+' : ''}${value.toLocaleString('pt-PT', { maximumFractionDigits: 1 })} pp`;

function Score({ value }: { value: number }) {
  return <span className={`delay ${tone(value)}`}>{percent(value)}</span>;
}

interface Option {
  value: string;
  label: string;
}

function Select(props: {
  label: string;
  all: string;
  value: string;
  options: Option[];
  onChange: (value: string) => void;
}) {
  return (
    <select
      aria-label={props.label}
      value={props.value}
      onChange={(event) => {
        props.onChange(event.target.value);
      }}
    >
      <option value="">{props.all}</option>
      {props.options.map((option) => (
        <option key={option.value} value={option.value}>
          {option.label}
        </option>
      ))}
    </select>
  );
}

interface TopProps {
  title: string;
  icon: IconName;
  mood: 'good' | 'bad';
  name: string | undefined;
  score: number | undefined;
  tag?: boolean;
}

function Top({ title, icon, mood, name, score, tag = false }: TopProps) {
  return (
    <section className={`panel top-card ${mood}`}>
      <Icon name={icon} />
      <h3>{title}</h3>
      <span className={tag ? 'tag' : 'top-name'}>{name ?? '—'}</span>
      <strong>{score === undefined ? '—' : percent(score)}</strong>
    </section>
  );
}

interface TableProps {
  kind: Kind;
  rows: Ranked<Line | Stop>[];
}

function MainTable({ kind, rows }: TableProps) {
  const stops = kind === 'stops';
  const trend = kind === 'better' || kind === 'worse';
  return (
    <table className="rank-table">
      <thead>
        <tr>
          <th scope="col">#</th>
          <th scope="col">{stops ? 'Paragem' : 'Linha'}</th>
          <th scope="col">{stops ? 'Zona' : 'Percurso'}</th>
          <th scope="col">Pontualidade</th>
          <th scope="col">{trend ? 'Variação' : 'Atraso médio'}</th>
        </tr>
      </thead>
      <tbody>
        {rows.map(({ item, score, delay, change }, index) => {
          let name;
          let detail;
          if ('long_name' in item) {
            const [from, to] = direction(item, null);
            name = (
              <Link className="tag" to={`/linhas/${encodeURIComponent(item.id)}`}>
                {item.id}
              </Link>
            );
            detail = to === '—' ? from : `${from} → ${to}`;
          } else {
            name = <Link to={`/paragens/${encodeURIComponent(item.id)}`}>{item.name}</Link>;
            detail = item.municipality ?? '—';
          }
          return (
            <tr key={item.id}>
              <td>{index + 1}</td>
              <th scope="row">{name}</th>
              <td className="detail-cell">{detail}</td>
              <td>
                <Score value={score} />
              </td>
              <td>{trend ? points(change) : minutes(delay)}</td>
            </tr>
          );
        })}
      </tbody>
    </table>
  );
}

function StopTable({ ranked }: { ranked: Ranked<Stop>[] }) {
  const [best, setBest] = useState(true);
  const rows = order(ranked, 'stops');
  if (!best) {
    rows.reverse();
  }
  return (
    <section className="panel">
      <div className="panel-head">
        <h3>
          <Icon name="pin" />
          Ranking de paragens
        </h3>
        <div className="toggle" role="group" aria-label="Ordem das paragens">
          {[true, false].map((value) => (
            <button
              key={String(value)}
              type="button"
              aria-pressed={best === value}
              onClick={() => {
                setBest(value);
              }}
            >
              {value ? 'Mais pontuais' : 'Menos pontuais'}
            </button>
          ))}
        </div>
      </div>
      <table className="rank-table">
        <thead>
          <tr>
            <th scope="col">#</th>
            <th scope="col">Paragem</th>
            <th scope="col">Zona</th>
            <th scope="col">Pontualidade</th>
          </tr>
        </thead>
        <tbody>
          {rows.slice(0, 5).map(({ item, score }, index) => (
            <tr key={item.id}>
              <td>{index + 1}</td>
              <th scope="row">
                <Link to={`/paragens/${encodeURIComponent(item.id)}`}>{item.name}</Link>
              </th>
              <td className="detail-cell">{item.municipality}</td>
              <td>
                <Score value={score} />
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </section>
  );
}

function HeatMap({ salt, day, hour }: { salt: string; day: string; hour: string }) {
  return (
    <section className="panel heat">
      <h3>
        <Icon name="chart" />
        Mapa de calor da pontualidade
      </h3>
      <table>
        <caption className="visually-hidden">Pontualidade por dia da semana e hora</caption>
        <tbody>
          {DAYS.map((name, d) => (
            <tr key={name}>
              <th scope="row">{name}</th>
              {HOURS.map((label, h) => {
                const value = heat(d, h, salt);
                const off = (day !== '' && day !== name) || (hour !== '' && hour !== label);
                return (
                  <td
                    key={label}
                    className={`heat-${String(heatLevel(value))}${off ? ' off' : ''}`}
                    title={`${name} ${label}: ${percent(value)}`}
                  >
                    <span className="visually-hidden">{percent(value)}</span>
                  </td>
                );
              })}
            </tr>
          ))}
        </tbody>
        <tfoot>
          <tr>
            <td />
            {HOURS.map((label) => (
              <th key={label} scope="col">
                {label}
              </th>
            ))}
          </tr>
        </tfoot>
      </table>
      <ul className="heat-legend">
        {['≥ 95%', '90% – 94%', '85% – 89%', '80% – 84%', '< 80%'].map((text, i) => (
          <li key={text}>
            <span className={`heat-${String(5 - i)}`} />
            {text}
          </li>
        ))}
      </ul>
    </section>
  );
}

export function RankingsPage() {
  useDocumentTitle('Rankings');
  const lines = useLines();
  const stops = useStopList('');
  const [period, setPeriod] = useState<string>('7');
  const [dates, setDates] = useState({ from: '', to: '' });
  const [kind, setKind] = useState<Kind>('lines');
  const [draft, setDraft] = useState(NO_FILTERS);
  const [filters, setFilters] = useState(NO_FILTERS);
  const [all, setAll] = useState(false);

  // The default view ('' salt) shows the same figures as the lines and stops pages.
  const salt = [
    period === '7' ? '' : period,
    period === 'custom' ? `${dates.from}${dates.to}` : '',
    filters.day,
    filters.hour,
  ].join('');
  const allStops = stops.data ?? [];
  const rankedLines = rank(
    (lines.data ?? []).filter((line) => filters.line === '' || line.id === filters.line),
    salt,
  );
  const rankedStops = rank(
    allStops.filter((stop) => filters.zone === '' || stop.municipality === filters.zone),
    salt,
  );
  const bestLines = order(rankedLines, 'lines');
  const bestStops = order(rankedStops, 'stops');
  const source: Ranked<Line | Stop>[] = kind === 'stops' ? rankedStops : rankedLines;
  const table = order(source, kind).slice(0, all ? 100 : 10);
  const chosen = KINDS.find((item) => item.id === kind);
  const zones = [...new Set(allStops.flatMap((stop) => stop.municipality ?? []))].sort();
  const change = (key: keyof Filters) => (value: string) => {
    setDraft({ ...draft, [key]: value });
  };

  return (
    <div className="rankings-page">
      <div className="lines-side">
        <h1>
          <Icon name="chart" />
          Rankings
        </h1>
        <p>Descobre as linhas e paragens mais (e menos) pontuais da Carris Metropolitana.</p>
        <section className="panel">
          <h3>
            <Icon name="calendar" />
            Período de análise
          </h3>
          <select
            aria-label="Período de análise"
            value={period}
            onChange={(event) => {
              setPeriod(event.target.value);
            }}
          >
            {PERIODS.map(([value, label]) => (
              <option key={value} value={value}>
                {value === 'custom' ? label : `Últimos ${label}`}
              </option>
            ))}
          </select>
        </section>
        <section className="panel">
          <fieldset className="kinds">
            <legend>
              <Icon name="filter" />
              Tipo de ranking
            </legend>
            {KINDS.map((item) => (
              <label key={item.id}>
                <input
                  type="radio"
                  name="kind"
                  checked={kind === item.id}
                  onChange={() => {
                    setKind(item.id);
                  }}
                />
                <Icon name={item.icon} />
                {item.label}
              </label>
            ))}
          </fieldset>
        </section>
        <form
          className="panel filters"
          onSubmit={(event) => {
            event.preventDefault();
            setFilters(draft);
          }}
        >
          <h3>
            <Icon name="filter" />
            Filtros (opcional)
          </h3>
          <Select
            label="Linha"
            all="Todas as linhas"
            value={draft.line}
            options={(lines.data ?? []).map((l) => ({
              value: l.id,
              label: `${l.id} · ${l.long_name}`,
            }))}
            onChange={change('line')}
          />
          <Select
            label="Zona"
            all="Todas as zonas (paragens)"
            value={draft.zone}
            options={zones.map((zone) => ({ value: zone, label: zone }))}
            onChange={change('zone')}
          />
          <Select
            label="Dia da semana"
            all="Todos os dias da semana"
            value={draft.day}
            options={DAYS.map((day) => ({ value: day, label: day }))}
            onChange={change('day')}
          />
          <Select
            label="Hora"
            all="Todas as horas"
            value={draft.hour}
            options={HOURS.map((hour) => ({ value: hour, label: hour }))}
            onChange={change('hour')}
          />
          <button type="submit" className="apply">
            <Icon name="search" />
            Aplicar filtros
          </button>
        </form>
        <Attribution />
      </div>
      <div className="rank-main">
        <div className="rank-head">
          <div>
            <h2>
              <Icon name="trophy" />
              Rankings de pontualidade
            </h2>
            <p>Valores ilustrativos: o Pontual ainda não calcula a pontualidade.</p>
          </div>
          <div className="toggle" role="group" aria-label="Período">
            {PERIODS.map(([value, label]) => (
              <button
                key={value}
                type="button"
                aria-pressed={period === value}
                onClick={() => {
                  setPeriod(value);
                }}
              >
                {value === 'custom' && <Icon name="calendar" />}
                {label}
              </button>
            ))}
          </div>
        </div>
        {period === 'custom' && (
          <div className="dates">
            {(['from', 'to'] as const).map((key) => (
              <label key={key}>
                {key === 'from' ? 'De' : 'Até'}
                <input
                  type="date"
                  value={dates[key]}
                  onChange={(event) => {
                    setDates({ ...dates, [key]: event.target.value });
                  }}
                />
              </label>
            ))}
          </div>
        )}
        <QueryState
          pending={lines.isPending || stops.isPending}
          error={lines.error ?? stops.error}
        />
        <div className="tops">
          <Top
            title="Linha mais pontual"
            icon="trophy"
            mood="good"
            tag
            name={bestLines[0]?.item.id}
            score={bestLines[0]?.score}
          />
          <Top
            title="Linha menos pontual"
            icon="trophy"
            mood="bad"
            tag
            name={bestLines.at(-1)?.item.id}
            score={bestLines.at(-1)?.score}
          />
          <Top
            title="Melhor paragem"
            icon="check"
            mood="good"
            name={bestStops[0]?.item.name}
            score={bestStops[0]?.score}
          />
          <Top
            title="Pior paragem"
            icon="target"
            mood="bad"
            name={bestStops.at(-1)?.item.name}
            score={bestStops.at(-1)?.score}
          />
        </div>
        <div className="rank-columns">
          <section className="panel">
            <h3>
              <Icon name={chosen?.icon ?? 'bus'} />
              {chosen?.title} <small>(pontualidade)</small>
            </h3>
            <MainTable kind={kind} rows={table} />
            <button
              type="button"
              className="see-line"
              onClick={() => {
                setAll(!all);
              }}
            >
              {all ? 'Ver só os 10 primeiros' : 'Ver ranking completo'}
              <Icon name="arrow" />
            </button>
          </section>
          <div className="rank-side">
            <StopTable ranked={rankedStops} />
            <HeatMap salt={salt} day={filters.day} hour={filters.hour} />
          </div>
        </div>
      </div>
    </div>
  );
}
