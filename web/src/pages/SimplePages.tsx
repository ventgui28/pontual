import { Link, useNavigate } from 'react-router';

import { Attribution } from '../components/Attribution';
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

const COMING = [
  'Linhas e paragens mais e menos pontuais',
  'Atrasos médios e comparação entre linhas',
  'Resultados por município',
  'Horas e dias com mais atrasos',
  'Evolução da pontualidade ao longo do tempo',
];

export function StatisticsPage() {
  useDocumentTitle('Estatísticas');
  return (
    <div className="page">
      <h1>Estatísticas</h1>
      <section className="panel">
        <h2>Ainda sem dados suficientes</h2>
        <p>
          O Pontual ainda não calcula atrasos, por isso não apresenta conclusões sobre a
          pontualidade. Quando houver dados suficientes, vais encontrar aqui:
        </p>
        <ul>
          {COMING.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
      </section>
      <Attribution />
    </div>
  );
}
