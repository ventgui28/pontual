import { Link, useNavigate } from 'react-router';

import { Icon, type IconName } from '../components/Icon';
import { SearchBox } from '../components/SearchBox';
import { useLines } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function SearchPage() {
  useDocumentTitle('Pesquisa');
  const lines = useLines();
  const navigate = useNavigate();
  return (
    <div className="page search-page">
      <h1>Pesquisa</h1>
      <SearchBox
        lines={lines.data ?? []}
        onPickLine={(id) => void navigate(`/linhas/${encodeURIComponent(id)}`)}
      />
    </div>
  );
}

const MORE: [string, IconName, string][] = [
  ['/linhas', 'bus', 'Linhas'],
  ['/paragens', 'pin', 'Paragens'],
  ['/estatisticas', 'chart', 'Estatísticas'],
  ['/sobre', 'info', 'Sobre'],
];

export function MorePage() {
  useDocumentTitle('Mais');
  return (
    <div className="page">
      <h1>Mais</h1>
      <ul className="more-links">
        {MORE.map(([to, icon, label]) => (
          <li key={to}>
            <Link className="panel" to={to}>
              <Icon name={icon} />
              {label}
              <Icon name="chevron" />
            </Link>
          </li>
        ))}
      </ul>
      <section className="panel">
        <h2>Instalar no telemóvel</h2>
        <p>
          <strong>Android (Chrome):</strong> abre o menu ⋮ e escolhe “Instalar aplicação” ou
          “Adicionar ao ecrã principal”.
        </p>
        <p>
          <strong>iPhone (Safari):</strong> carrega em Partilhar e depois em “Adicionar ao ecrã
          principal”.
        </p>
      </section>
    </div>
  );
}
