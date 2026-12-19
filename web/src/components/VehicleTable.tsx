import { useState } from 'react';
import { Link } from 'react-router';

import type { Vehicle } from '../api/types';
import { lisbonTime } from '../lib/format';

const PAGE = 50;

function byLine(a: Vehicle, b: Vehicle): number {
  return (
    (a.line_id ?? '').localeCompare(b.line_id ?? '') || a.vehicle_id.localeCompare(b.vehicle_id)
  );
}

/** The accessible alternative to the map: the same vehicles, as text. */
export function VehicleTable({ vehicles }: { vehicles: Vehicle[] }) {
  const [shown, setShown] = useState(PAGE);
  if (vehicles.length === 0) {
    return <p>Não há autocarros para mostrar neste momento.</p>;
  }
  return (
    <>
      <div className="table-scroll">
        <table>
          <caption>Autocarros em circulação ({vehicles.length})</caption>
          <thead>
            <tr>
              <th scope="col">Linha</th>
              <th scope="col">Destino</th>
              <th scope="col">Visto às</th>
              <th scope="col">Velocidade</th>
              <th scope="col">Posição</th>
            </tr>
          </thead>
          <tbody>
            {[...vehicles]
              .sort(byLine)
              .slice(0, shown)
              .map((vehicle) => (
                <tr key={vehicle.vehicle_id}>
                  <th scope="row">
                    {vehicle.line_id === null ? (
                      '—'
                    ) : (
                      <Link to={`/linhas/${encodeURIComponent(vehicle.line_id)}`}>
                        {vehicle.line_id}
                      </Link>
                    )}
                  </th>
                  <td>{vehicle.headsign ?? '—'}</td>
                  <td>{lisbonTime(vehicle.observed_at)}</td>
                  <td>
                    {vehicle.speed_kmh === null
                      ? '—'
                      : `${String(Math.round(vehicle.speed_kmh))} km/h`}
                  </td>
                  <td>
                    {vehicle.lat.toFixed(4)}, {vehicle.lon.toFixed(4)}
                  </td>
                </tr>
              ))}
          </tbody>
        </table>
      </div>
      {shown < vehicles.length && (
        <button
          type="button"
          onClick={() => {
            setShown(shown + PAGE);
          }}
        >
          Mostrar mais autocarros
        </button>
      )}
    </>
  );
}
