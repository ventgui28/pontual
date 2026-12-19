import { useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router';

import type { Pattern } from '../api/types';
import { LazyMap } from '../components/LazyMap';
import { QueryState } from '../components/QueryState';
import { SelectedVehicle } from '../components/SelectedVehicle';
import { StaleNotice } from '../components/StaleNotice';
import { VehicleTable } from '../components/VehicleTable';
import { useLine, useVehicles } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { paths, stopPoints, vehiclePoints } from '../lib/geo';

function PatternStops({ pattern }: { pattern: Pattern }) {
  return (
    <details>
      <summary>
        Para {pattern.headsign ?? 'destino desconhecido'} ({pattern.stops.length} paragens)
      </summary>
      <ol>
        {pattern.stops.map((stop) => (
          <li key={stop.sequence}>
            <Link to={`/paragens/${encodeURIComponent(stop.id)}`}>{stop.name}</Link>
          </li>
        ))}
      </ol>
    </details>
  );
}

export function LinePage() {
  const { lineId = '' } = useParams();
  useDocumentTitle(`Linha ${lineId}`);
  const navigate = useNavigate();
  const line = useLine(lineId);
  const vehicles = useVehicles(lineId);
  const [selected, setSelected] = useState<string | null>(null);

  const list = useMemo(() => vehicles.data?.vehicles ?? [], [vehicles.data]);
  const points = useMemo(
    () => vehiclePoints(list, line.data ? [line.data] : []),
    [list, line.data],
  );
  const routes = useMemo(() => paths(line.data), [line.data]);
  const stops = useMemo(() => stopPoints(line.data), [line.data]);

  return (
    <>
      <h1>Linha {lineId}</h1>
      <QueryState pending={line.isPending} error={line.data ? null : line.error} />
      {line.data && (
        <>
          <p>{line.data.long_name}</p>
          <StaleNotice dataAgeS={vehicles.data?.data_age_s} failed={vehicles.isError} />
          <LazyMap
            label={`Mapa do percurso da linha ${lineId}`}
            vehicles={points}
            paths={routes}
            stops={stops}
            onSelectVehicle={setSelected}
            onSelectStop={(stopId) => {
              void navigate(`/paragens/${encodeURIComponent(stopId)}`);
            }}
          />
          <SelectedVehicle vehicle={list.find((v) => v.vehicle_id === selected)} />
          <h2>Percursos e paragens</h2>
          {line.data.patterns.length === 0 && <p>Sem viagens previstas nos próximos dias.</p>}
          {line.data.patterns.map((pattern) => (
            <PatternStops key={pattern.id} pattern={pattern} />
          ))}
          <h2>Autocarros desta linha</h2>
          {vehicles.data && <VehicleTable key={lineId} vehicles={list} />}
        </>
      )}
    </>
  );
}
