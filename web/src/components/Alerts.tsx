import { useState } from 'react';

import { useAlerts } from '../hooks/queries';
import { Icon } from './Icon';

const SHOWN = 3;

interface Props {
  lineIds: string[];
  stopIds?: string[];
  /** Said when the source answers and has nothing. Silent without it. */
  none?: string;
}

/** Service changes published by the operator, for some lines and stops. */
export function Alerts({ lineIds, stopIds = [], none }: Props) {
  const alerts = useAlerts(lineIds, stopIds);
  const [all, setAll] = useState(false);
  if (lineIds.length === 0 && stopIds.length === 0) {
    return null;
  }
  if (alerts.isError || alerts.data?.available === false) {
    return <p className="hint">Não foi possível obter os avisos de serviço.</p>;
  }
  const found = alerts.data?.alerts ?? [];
  if (found.length === 0) {
    return alerts.data && none !== undefined ? <p className="hint">{none}</p> : null;
  }
  return (
    <section className="alerts" aria-label="Avisos de serviço">
      {found.slice(0, all ? undefined : SHOWN).map((alert) => (
        <details key={alert.id}>
          <summary>
            <Icon name="alert" />
            <span>{alert.header}</span>
          </summary>
          <p>{alert.description}</p>
        </details>
      ))}
      {found.length > SHOWN && (
        <button
          type="button"
          onClick={() => {
            setAll(!all);
          }}
        >
          {all ? 'Ver menos avisos' : `Ver os ${String(found.length)} avisos`}
        </button>
      )}
    </section>
  );
}
