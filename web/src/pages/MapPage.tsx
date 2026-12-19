import { useMemo, useState } from 'react';
import { Link, useSearchParams } from 'react-router';

import { LazyMap } from '../components/LazyMap';
import { QueryState } from '../components/QueryState';
import { SelectedVehicle } from '../components/SelectedVehicle';
import { StaleNotice } from '../components/StaleNotice';
import { VehicleTable } from '../components/VehicleTable';
import { useLine, useLines, useVehicles } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';
import { paths, vehiclePoints } from '../lib/geo';

export function MapPage() {
  useDocumentTitle('Mapa ao vivo');
  const [params, setParams] = useSearchParams();
  const lineId = params.get('linha');
  const lines = useLines();
  const line = useLine(lineId);
  const vehicles = useVehicles(lineId);
  const [selected, setSelected] = useState<string | null>(null);

  const list = useMemo(() => vehicles.data?.vehicles ?? [], [vehicles.data]);
  const points = useMemo(() => vehiclePoints(list, lines.data ?? []), [list, lines.data]);
  const routes = useMemo(() => paths(line.data), [line.data]);

  return (
    <>
      <h1>Autocarros ao vivo</h1>
      <p>
        <label htmlFor="line-filter">Filtrar por linha </label>
        <select
          id="line-filter"
          value={lineId ?? ''}
          onChange={(event) => {
            setSelected(null);
            setParams(event.target.value === '' ? {} : { linha: event.target.value });
          }}
        >
          <option value="">Todas as linhas</option>
          {(lines.data ?? []).map((option) => (
            <option key={option.id} value={option.id}>
              {option.id} · {option.long_name}
            </option>
          ))}
        </select>{' '}
        {lineId !== null && (
          <Link to={`/linhas/${encodeURIComponent(lineId)}`}>Ver percurso e paragens</Link>
        )}
      </p>
      <StaleNotice dataAgeS={vehicles.data?.data_age_s} failed={vehicles.isError} />
      <p>
        <a href="#lista">Ver a lista em vez do mapa</a>
      </p>
      <LazyMap
        label="Mapa dos autocarros ao vivo"
        vehicles={points}
        paths={routes}
        onSelectVehicle={setSelected}
      />
      <SelectedVehicle vehicle={list.find((v) => v.vehicle_id === selected)} />
      <section id="lista" aria-labelledby="lista-titulo" tabIndex={-1}>
        <h2 id="lista-titulo">Lista de autocarros</h2>
        <QueryState pending={vehicles.isPending} error={vehicles.data ? null : vehicles.error} />
        {vehicles.data && <VehicleTable key={lineId ?? ''} vehicles={list} />}
      </section>
    </>
  );
}
