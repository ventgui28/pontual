import { Link } from 'react-router';

import type { Line } from '../api/types';
import { DEFAULT_COLOR } from '../lib/geo';

export function LineBadge({ line }: { line: Pick<Line, 'id' | 'color' | 'text_color'> }) {
  return (
    <Link
      className="badge"
      to={`/linhas/${encodeURIComponent(line.id)}`}
      style={{
        backgroundColor: line.color ?? DEFAULT_COLOR,
        color: line.text_color ?? '#ffffff',
      }}
      aria-label={`Linha ${line.id}`}
    >
      {line.id}
    </Link>
  );
}
