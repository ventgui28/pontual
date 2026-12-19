import { Link } from 'react-router';

import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Página não encontrada');
  return (
    <>
      <h1>Página não encontrada</h1>
      <p>
        <Link to="/">Voltar ao mapa</Link>
      </p>
    </>
  );
}
