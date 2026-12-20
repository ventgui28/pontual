import { Link } from 'react-router';

import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function NotFoundPage() {
  useDocumentTitle('Página não encontrada');
  return (
    <>
      <h1>Página não encontrada</h1>
      <p>Esta morada não existe ou mudou de sítio.</p>
      <p>
        <Link className="primary" to="/">
          Voltar ao mapa
        </Link>
      </p>
    </>
  );
}
