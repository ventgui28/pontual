import { Link } from 'react-router';

import type { Vehicle } from '../api/types';
import { lisbonTime } from '../lib/format';

export function SelectedVehicle({ vehicle }: { vehicle: Vehicle | undefined }) {
  return (
    <div role="status">
      {vehicle && (
        <p>
          {vehicle.line_id === null ? (
            'Autocarro sem linha atribuída'
          ) : (
            <Link to={`/linhas/${encodeURIComponent(vehicle.line_id)}`}>
              Linha {vehicle.line_id}
            </Link>
          )}
          {vehicle.headsign !== null && ` para ${vehicle.headsign}`}. Visto às{' '}
          {lisbonTime(vehicle.observed_at)}.
        </p>
      )}
    </div>
  );
}
