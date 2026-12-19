import { useDocumentTitle } from '../hooks/useDocumentTitle';

export function AboutPage() {
  useDocumentTitle('Sobre');
  return (
    <>
      <h1>Sobre o Pontual</h1>
      <p>
        O Pontual mostra onde estão os autocarros da Carris Metropolitana e, mais à frente, quão
        pontual é cada linha e cada paragem.
      </p>
      <h2>Limitações</h2>
      <ul>
        <li>As posições vêm da Carris Metropolitana e podem ter alguns minutos de atraso.</li>
        <li>As horas nas paragens são as do horário oficial, sem contar com atrasos.</li>
        <li>O cálculo de atrasos ainda não está disponível.</li>
      </ul>
      <p>Este projeto não tem ligação à Carris Metropolitana nem à TML.</p>
    </>
  );
}
