import { useMemo, useState } from 'react';
import { useNavigate } from 'react-router';

import type { LineDetail as Detail, Pattern } from '../../api/types';
import { useLines, useVehicles } from '../../hooks/queries';
import { paths, stopPoints, vehiclePoints } from '../../lib/geo';
import { direction } from '../../lib/route';
import { Actions } from '../Actions';
import { Icon, type IconName } from '../Icon';
import { LazyMap } from '../LazyMap';
import { QueryState } from '../QueryState';
import { SelectedVehicle } from '../SelectedVehicle';
import { StaleNotice } from '../StaleNotice';
import { VehicleTable } from '../VehicleTable';
import { Departures, Punctuality } from './Panels';
import { Stops } from './Stops';

const TABS = [
  { id: 'departures', label: 'Partidas', icon: 'clock' },
  { id: 'route', label: 'Percurso', icon: 'map' },
  { id: 'stops', label: 'Paragens', icon: 'pin' },
  { id: 'punctuality', label: 'Pontualidade', icon: 'chart' },
] as const satisfies readonly { id: string; label: string; icon: IconName }[];

type Tab = (typeof TABS)[number]['id'];

function Route({ line }: { line: Detail }) {
  const navigate = useNavigate();
  const lines = useLines();
  const vehicles = useVehicles(line.id);
  const [selected, setSelected] = useState<string | null>(null);
  const list = useMemo(() => vehicles.data?.vehicles ?? [], [vehicles.data]);
  const points = useMemo(() => vehiclePoints(list, lines.data ?? []), [list, lines.data]);
  const routes = useMemo(() => paths(line), [line]);
  const stops = useMemo(() => stopPoints(line), [line]);

  return (
    <div className="panel route">
      <StaleNotice dataAgeS={vehicles.data?.data_age_s} failed={vehicles.isError} />
      <LazyMap
        label={`Mapa da linha ${line.id}`}
        vehicles={points}
        paths={routes}
        stops={stops}
        selectedVehicle={selected}
        onSelectVehicle={setSelected}
        onSelectStop={(id) => void navigate(`/paragens/${encodeURIComponent(id)}`)}
      />
      <SelectedVehicle
        vehicle={list.find((v) => v.vehicle_id === selected)}
        lines={lines.data ?? []}
        generatedAt={vehicles.data?.generated_at}
        onClose={() => {
          setSelected(null);
        }}
      />
      <h3>Autocarros desta linha</h3>
      <QueryState pending={vehicles.isPending} error={vehicles.data ? null : vehicles.error} />
      {vehicles.data && <VehicleTable vehicles={list} />}
    </div>
  );
}

export function LineDetail({ line }: { line: Detail }) {
  const [tab, setTab] = useState<Tab>('departures');
  const [index, setIndex] = useState(0);
  const pattern: Pattern | undefined = line.patterns[index] ?? line.patterns[0];
  const [from, to] = direction(line, pattern?.headsign ?? null);
  const swap = () => {
    setIndex((index + 1) % Math.max(1, line.patterns.length));
  };

  return (
    <>
      <div className="line-head">
        <h2>
          <span className="tag">{line.id}</span>
          <span>{from}</span>
          {from !== '' && <Icon name="arrow" />}
          <span>{to}</span>
        </h2>
        <Actions type="line" id={line.id} />
      </div>
      <div className="tabs" role="tablist" aria-label="Informação da linha">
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
            {item.label}
          </button>
        ))}
      </div>
      <div className="tab-body" role="tabpanel">
        {tab === 'departures' && <Departures line={line} pattern={pattern} onSwap={swap} />}
        {tab === 'route' && <Route line={line} />}
        {tab === 'stops' && <Stops line={line} />}
        {tab === 'punctuality' && <Punctuality lineId={line.id} />}
      </div>
    </>
  );
}
