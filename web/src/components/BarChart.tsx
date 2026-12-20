export interface Bar {
  label: string;
  value: number;
  /** How the value reads, for the tooltip and for screen readers. */
  text: string;
  tone?: 'good' | 'fair';
}

interface Props {
  bars: Bar[];
  max: number;
  /** Axis labels, from the top down. */
  ticks: string[];
  /** Write each value over its bar. */
  labelled?: boolean;
}

export function BarChart({ bars, max, ticks, labelled = false }: Props) {
  return (
    <div className={labelled ? 'plot labelled' : 'plot'}>
      <div className="y-axis" aria-hidden="true">
        {ticks.map((tick) => (
          <span key={tick}>{tick}</span>
        ))}
      </div>
      <ol>
        {bars.map((bar) => (
          <li key={bar.label} title={`${bar.label}: ${bar.text}`}>
            <span
              className={`bar ${bar.tone ?? ''}`}
              style={{ height: `${String((bar.value / max) * 100)}%` }}
              aria-hidden="true"
            >
              {labelled && <span className="bar-value">{bar.text}</span>}
            </span>
            <span className="hour">{bar.label}</span>
            <span className="visually-hidden">{bar.text}</span>
          </li>
        ))}
      </ol>
    </div>
  );
}
