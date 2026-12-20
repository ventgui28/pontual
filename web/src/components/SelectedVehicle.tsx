import type { Line, Vehicle } from '../api/types';
import { ageText, lisbonTime } from '../lib/format';
import { Icon } from './Icon';
import { LineBadge } from './LineBadge';

interface Props {
  vehicle: Vehicle | undefined;
  lines: Line[];
  /** When the server answered: ages are measured against its clock, not the browser's. */
  generatedAt: string | undefined;
  onClose: () => void;
}

export function SelectedVehicle({ vehicle, lines, generatedAt, onClose }: Props) {
  return (
    <div role="status">
      {vehicle && (
        <div className="card">
          <p className="card-title">
            {vehicle.line_id === null ? (
              'Autocarro sem linha atribuída'
            ) : (
              <LineBadge
                line={
                  lines.find((line) => line.id === vehicle.line_id) ?? {
                    id: vehicle.line_id,
                    color: null,
                    text_color: null,
                  }
                }
              />
            )}{' '}
            {vehicle.headsign}
          </p>
          <p className="card-detail">
            Visto às {lisbonTime(vehicle.observed_at)}
            {generatedAt !== undefined &&
              ` (há ${ageText(
                Math.max(
                  0,
                  Math.round((Date.parse(generatedAt) - Date.parse(vehicle.observed_at)) / 1000),
                ),
              )})`}
            {vehicle.speed_kmh !== null && ` · ${String(Math.round(vehicle.speed_kmh))} km/h`}
          </p>
          <button type="button" className="card-close" aria-label="Fechar" onClick={onClose}>
            <Icon name="close" />
          </button>
        </div>
      )}
    </div>
  );
}
