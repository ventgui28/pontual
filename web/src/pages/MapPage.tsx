import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';

import { Attribution } from '../components/Attribution';
import { Sidebar, type View } from '../components/dashboard/Sidebar';
import { Stats } from '../components/dashboard/Stats';
import { Icon } from '../components/Icon';
import { LazyMap } from '../components/LazyMap';
import { QueryState } from '../components/QueryState';
import { StaleNotice } from '../components/StaleNotice';
import { VehicleTable } from '../components/VehicleTable';
import { useLine, useLines, useVehicles } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { delayStatus, demoDelay } from '../lib/demo';
import { paths, stopPoints, vehiclePoints } from '../lib/geo';
import { central } from '../lib/route';

const ROUTE_COLOR = '#f2bd00';

function Legend({ lineId }: { lineId: string | null | undefined }) {
  return (
    <div className="legend">
      <h2>Legenda</h2>
      <ul>
        <li>
          <span className="key route" /> Linha selecionada{lineId != null && ` (${lineId})`}
        </li>
        <li>
          <span className="key dot ok" /> Autocarro a horas (≤ 2 min)
        </li>
        <li>
          <span className="key dot late" /> Atraso ligeiro (3 – 5 min)
        </li>
        <li>
          <span className="key dot very-late" /> Atraso elevado (&gt; 5 min)
        </li>
        <li>
          <span className="key stop" /> Paragem da linha
        </li>
      </ul>
    </div>
  );
}

export function MapPage() {
  useDocumentTitle('Mapa ao vivo');
  const [params, setParams] = useSearchParams();
  const lineId = params.get('linha');
  const lines = useLines();
  const vehicles = useVehicles(lineId);
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState<View>('map');

  const list = useMemo(
    () =>
      [...(vehicles.data?.vehicles ?? [])].sort(
        (a, b) =>
          Number(a.line_id === null) - Number(b.line_id === null) ||
          a.vehicle_id.localeCompare(b.vehicle_id),
      ),
    [vehicles.data],
  );
  const found = list.find((v) => v.vehicle_id === picked);
  // Until the person picks one, show a bus near the middle of the map, and stay with it.
  const selected = found ?? central(list);
  if (!found && selected) {
    setPicked(selected.vehicle_id);
  }
  const line = useLine(selected?.line_id ?? lineId);
  const pattern = line.data?.patterns.find((p) => p.id === selected?.pattern_id);

  const points = useMemo(
    () =>
      vehiclePoints(list, lines.data ?? []).map((point) => ({
        ...point,
        status: delayStatus(demoDelay(point.id)),
      })),
    [list, lines.data],
  );
  const shown = useMemo(
    () => (line.data && pattern ? { ...line.data, patterns: [pattern] } : line.data),
    [line.data, pattern],
  );
  const routes = useMemo(
    () => paths(shown).map((path) => ({ ...path, color: ROUTE_COLOR })),
    [shown],
  );
  const stops = useMemo(() => stopPoints(shown), [shown]);

  const showLine = (id: string | null) => {
    setPicked(null);
    setParams(id === null ? {} : { linha: id });
  };

  return (
    <div className="dashboard">
      <Sidebar
        lines={lines.data ?? []}
        lineId={lineId}
        vehicles={list}
        selected={selected}
        pattern={pattern}
        generatedAt={vehicles.data?.generated_at}
        view={view}
        onView={setView}
        onPickLine={showLine}
        onSelect={setPicked}
      />
      <div className="board">
        <div className="board-title">
          <h1>
            <Icon name="pin" />
            Mapa ao vivo
          </h1>
          <p>Acompanha os autocarros da Carris Metropolitana em tempo real.</p>
        </div>
        <div className="map-frame">
          <StaleNotice dataAgeS={vehicles.data?.data_age_s} failed={vehicles.isError} />
          {view === 'map' ? (
            <>
              <LazyMap
                label="Mapa dos autocarros ao vivo"
                vehicles={points}
                paths={routes}
                stops={stops}
                selectedVehicle={selected?.vehicle_id ?? null}
                onSelectVehicle={setPicked}
                fit={lineId !== null}
              />
              <Legend lineId={selected?.line_id} />
            </>
          ) : (
            <div className="map list-view">
              <QueryState
                pending={vehicles.isPending}
                error={vehicles.data ? null : vehicles.error}
              />
              {vehicles.data && <VehicleTable key={lineId ?? ''} vehicles={list} />}
            </div>
          )}
          <div className="map-notes">
            <Attribution />
            <p>
              <Icon name="info" />
              Atrasos e estatísticas ilustrativos
            </p>
          </div>
        </div>
        <Stats active={list.length} lines={lines.data ?? []} />
      </div>
    </div>
  );
}
