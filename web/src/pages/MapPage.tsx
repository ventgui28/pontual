import { useMemo, useState } from 'react';
import { useSearchParams } from 'react-router';

import { Attribution } from '../components/Attribution';
import { Sidebar, type View } from '../components/dashboard/Sidebar';
import { Icon } from '../components/Icon';
import { LazyMap } from '../components/LazyMap';
import { QueryState } from '../components/QueryState';
import { StaleNotice } from '../components/StaleNotice';
import { VehicleTable } from '../components/VehicleTable';
import { useLine, useLines, useVehicles } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { useFavourites } from '../lib/favourites';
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
          <span className="key stop" /> Paragem da linha
        </li>
      </ul>
    </div>
  );
}

export function MapPage() {
  useDocumentTitle('Mapa');
  const [params, setParams] = useSearchParams();
  const lineId = params.get('linha');
  const lines = useLines();
  const vehicles = useVehicles(lineId);
  const [picked, setPicked] = useState<string | null>(null);
  const [view, setView] = useState<View>('map');

  const favourites = useFavourites();
  const mine = useMemo(
    () => new Set(favourites.filter((f) => f.type === 'line').map((f) => f.id)),
    [favourites],
  );
  const [everyBus, setEveryBus] = useState(false);
  // A line picked in the filter wins over the favourites.
  const onlyMine = mine.size > 0 && !everyBus && lineId === null;
  const list = useMemo(
    () =>
      (vehicles.data?.vehicles ?? [])
        .filter((v) => !onlyMine || mine.has(v.line_id ?? ''))
        .sort(
          (a, b) =>
            Number(a.line_id === null) - Number(b.line_id === null) ||
            a.vehicle_id.localeCompare(b.vehicle_id),
        ),
    [vehicles.data, onlyMine, mine],
  );
  const found = list.find((v) => v.vehicle_id === picked);
  // Until the person picks one, show a bus near the middle of the map, and stay with it.
  const selected = found ?? central(list);
  if (!found && selected) {
    setPicked(selected.vehicle_id);
  }
  const line = useLine(selected?.line_id ?? lineId);
  const pattern = line.data?.patterns.find((p) => p.id === selected?.pattern_id);

  const points = useMemo(() => vehiclePoints(list, lines.data ?? []), [list, lines.data]);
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
            Mapa
          </h1>
          <p>Acompanha os autocarros da Carris Metropolitana em tempo real.</p>
        </div>
        {mine.size > 0 && lineId === null && (
          <div className="scope">
            <div className="segmented" role="group" aria-label="Autocarros a mostrar">
              {[false, true].map((value) => (
                <button
                  key={String(value)}
                  type="button"
                  aria-pressed={everyBus === value}
                  onClick={() => {
                    setEveryBus(value);
                    setPicked(null);
                  }}
                >
                  {value ? 'Todos os autocarros' : 'As minhas linhas'}
                </button>
              ))}
            </div>
            {onlyMine && vehicles.data && list.length === 0 && (
              <p className="hint" role="status">
                Nenhum autocarro das tuas linhas em circulação agora.
              </p>
            )}
          </div>
        )}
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
          </div>
        </div>
      </div>
    </div>
  );
}
