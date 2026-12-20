import { useState } from 'react';

import type { StopDetail } from '../api/types';
import { useArrivals } from '../hooks/queries';
import { usePosition } from '../hooks/usePosition';
import { lisbonTime } from '../lib/format';
import { leaveAdvice, walkMinutes } from '../lib/leave';
import { metresBetween } from '../lib/place';
import { Icon } from './Icon';

const MARGINS = [0, 2, 3, 5, 10];
const MARGIN_KEY = 'pontual-margin';
/** Further than this, walking is not the way to get there. */
const TOO_FAR_M = 3000;

function savedMargin(): number {
  try {
    const value = Number(window.localStorage.getItem(MARGIN_KEY) ?? '3');
    return MARGINS.includes(value) ? value : 3;
  } catch {
    return 3;
  }
}

const minutes = (n: number) => (n === 1 ? '1 minuto' : `${String(n)} minutos`);

export function LeaveAssistant({ stop }: { stop: StopDetail }) {
  const { position, problem, searching, ask } = usePosition();
  const arrivals = useArrivals(stop.id);
  const [line, setLine] = useState('');
  const [margin, setMargin] = useState(savedMargin);

  const metres = position ? metresBetween(position, stop) : null;
  const walk = metres === null || metres > TOO_FAR_M ? null : walkMinutes(metres);
  const coming = (arrivals.data?.arrivals ?? []).filter((a) => line === '' || a.line_id === line);
  const advice =
    walk === null || !arrivals.data
      ? null
      : leaveAdvice(coming, arrivals.data.generated_at, walk, margin);

  return (
    <section className="panel leave" aria-labelledby="sair">
      <h3 id="sair">
        <Icon name="clock" />
        Quando devo sair?
      </h3>
      {!position && (
        <button type="button" className="primary" disabled={searching} onClick={ask}>
          <Icon name="target" />
          {searching ? 'A procurar-te…' : 'Calcular com a minha localização'}
        </button>
      )}
      <p role="status">{problem}</p>
      {position && (
        <>
          <div className="leave-options">
            <label>
              Linha
              <select
                value={line}
                onChange={(event) => {
                  setLine(event.target.value);
                }}
              >
                <option value="">Qualquer linha</option>
                {stop.lines.map((item) => (
                  <option key={item.id} value={item.id}>
                    {item.id}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Margem de segurança
              <select
                value={margin}
                onChange={(event) => {
                  const value = Number(event.target.value);
                  setMargin(value);
                  try {
                    window.localStorage.setItem(MARGIN_KEY, String(value));
                  } catch {
                    // Kept for this visit only.
                  }
                }}
              >
                {MARGINS.map((value) => (
                  <option key={value} value={value}>
                    {minutes(value)}
                  </option>
                ))}
              </select>
            </label>
          </div>
          {walk === null && <p>Estás longe demais desta paragem para ires a pé.</p>}
          {walk !== null && arrivals.data && !advice && (
            <p>Não há, para já, um autocarro que consigas apanhar.</p>
          )}
          {walk !== null && advice && (
            <div aria-live="polite">
              <p className="leave-now">
                {advice.leaveIn === 0
                  ? 'Deves sair agora.'
                  : `Deves sair dentro de ${minutes(advice.leaveIn)}.`}
              </p>
              <p>
                O teu autocarro ({advice.arrival.line_id}) chega dentro de {minutes(advice.wait)},
                às{' '}
                {lisbonTime(advice.arrival.estimated_arrival ?? advice.arrival.scheduled_arrival)}.
              </p>
              <p>Demoras aproximadamente {minutes(walk)} a chegar à paragem.</p>
              {advice.missed > 0 && <p>O anterior já não dá tempo de apanhar.</p>}
              <p className="hint">
                São estimativas, não garantias.{' '}
                {advice.estimated
                  ? 'A chegada usa a estimativa oficial.'
                  : 'A chegada usa o horário previsto, que não inclui atrasos.'}{' '}
                O caminho é calculado em linha reta, com folga.
              </p>
            </div>
          )}
        </>
      )}
    </section>
  );
}
