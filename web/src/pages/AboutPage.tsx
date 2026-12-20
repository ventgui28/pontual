import hero from '../assets/about-hero.webp';
import { Icon, type IconName } from '../components/Icon';
import { useStatus } from '../hooks/queries';
import { useDocumentTitle } from '../hooks/useDocumentTitle';

const REPO = 'https://github.com/ventgui28/pontual';

const GOALS = [
  'Mapa ao vivo com a posição de todos os veículos.',
  'Estatísticas de atraso por linha, paragem, dia da semana e hora.',
  'Previsão de chegada a uma paragem com base no histórico.',
  'Plataforma aberta e documentada, com foco em fiabilidade, acessibilidade e custo zero.',
];

const STEPS: [IconName, string, string][] = [
  [
    'cloud',
    'Recolha de dados',
    'Posições em tempo real e horários (GTFS) da Carris Metropolitana.',
  ],
  ['database', 'Armazenamento', 'Dados atuais e históricos em PostgreSQL + PostGIS.'],
  [
    'gear',
    'Processamento',
    'Cálculo de atrasos e agregados por hora e por dia. Previsões em construção.',
  ],
  ['monitor', 'Plataforma', 'Mapa, horários, linhas e paragens.'],
];

const TECH: [IconName, string][] = [
  ['layers', 'Docker'],
  ['database', 'PostgreSQL + PostGIS'],
  ['gauge', 'Redis'],
  ['gear', 'FastAPI'],
  ['code', 'React'],
  ['pin', 'MapLibre'],
];

const LINKS: [IconName, string, string][] = [
  ['code', 'Repositório', REPO],
  ['file', 'Documentação', `${REPO}/blob/main/docs/spec.md`],
  ['layers', 'ADRs', `${REPO}/tree/main/docs/adr`],
];

function Title({ icon, text }: { icon: IconName; text: string }) {
  return (
    <h2>
      <Icon name={icon} />
      {text}
    </h2>
  );
}

function System() {
  const status = useStatus();
  const age = status.data?.data_age_s;
  const live = typeof age === 'number' && age < 60;
  const text = status.isPending
    ? 'A verificar…'
    : status.isError
      ? 'Sem ligação'
      : live
        ? 'Operacional'
        : 'Dados atrasados';
  return (
    <section className="panel about-status">
      <Title icon="activity" text="Estado do sistema" />
      <dl>
        <div>
          <dt className="visually-hidden">Estado</dt>
          <dd className={`delay ${live ? 'ok' : 'late'}`}>{text}</dd>
        </div>
        <div>
          <dt>Disponibilidade (30 dias)</dt>
          <dd className="figure">—</dd>
        </div>
        <div>
          <dt>Latência da API (p95)</dt>
          <dd className="figure">—</dd>
        </div>
      </dl>
      <p>A disponibilidade e a latência só serão medidas quando o site estiver publicado.</p>
    </section>
  );
}

export function AboutPage() {
  useDocumentTitle('Sobre');
  return (
    <div className="about-page">
      <div className="about-intro">
        <h1>
          <Icon name="info" />
          Sobre o Pontual
        </h1>
        <p className="lead">
          O Pontual é uma plataforma que acompanha os autocarros da Carris Metropolitana em tempo
          real e vai analisar a sua pontualidade com base em dados históricos.
        </p>
        <p>
          O objetivo é dar uma visão clara, útil e baseada em dados sobre o desempenho das linhas e
          paragens, respondendo a perguntas como “a linha 1720 costuma atrasar às 8h?” ou “qual a
          paragem mais imprevisível da minha zona?”.
        </p>
        <p className="soon">
          Os atrasos são calculados a partir das posições dos autocarros e são aproximados: só há
          estatísticas com pelo menos 20 passagens. As previsões próprias ainda estão em construção.
          Este projeto não tem ligação à Carris Metropolitana nem à TML.
        </p>
      </div>
      <img
        className="about-hero"
        src={hero}
        alt="Ilustração de um autocarro amarelo junto ao rio, com uma ponte ao fundo"
      />
      <section className="panel about-goals">
        <Title icon="target" text="Objetivos do projeto" />
        <ul>
          {GOALS.map((goal) => (
            <li key={goal}>
              <Icon name="check" />
              {goal}
            </li>
          ))}
        </ul>
      </section>
      <section className="panel about-how">
        <Title icon="layers" text="Como funciona" />
        <p>Da recolha dos dados à informação que vê na plataforma.</p>
        <ol>
          {STEPS.map(([icon, title, text]) => (
            <li key={title}>
              <span className="step-icon">
                <Icon name={icon} />
              </span>
              <strong>{title}</strong>
              <span>{text}</span>
            </li>
          ))}
        </ol>
      </section>
      <div className="about-column">
        <section className="panel">
          <Title icon="database" text="Fontes de dados" />
          <p>
            Todos os dados vêm da API pública da Carris Metropolitana (versão 2), incluindo posições
            em tempo real e GTFS estático.
          </p>
          <a className="api-link" href="https://docs.carrismetropolitana.pt/api">
            <Icon name="external" />
            <span>
              <strong>Documentação da API</strong>
              docs.carrismetropolitana.pt
            </span>
            <Icon name="chevron" />
          </a>
        </section>
        <section className="panel">
          <Title icon="award" text="Atribuição e licença" />
          <p>
            Os dados são disponibilizados pela Carris Metropolitana / TML sob licença CC BY 4.0.
          </p>
          <p className="credits">
            <a href="https://creativecommons.org/licenses/by/4.0/">CC BY 4.0</a>
            <a href="https://www.carrismetropolitana.pt/">Carris Metropolitana</a>
            <span>TML</span>
          </p>
        </section>
      </div>
      <section className="panel about-tech">
        <Title icon="code" text="Tecnologias" />
        <ul>
          {TECH.map(([icon, name]) => (
            <li key={name}>
              <Icon name={icon} />
              {name}
            </li>
          ))}
        </ul>
      </section>
      <section className="panel about-docs">
        <Title icon="book" text="Documentação e código" />
        <p>
          Acede ao código do projeto, à documentação de arquitetura e às decisões de design (ADRs).
        </p>
        <p className="doc-links">
          {LINKS.map(([icon, name, href]) => (
            <a key={name} href={href}>
              <Icon name={icon} />
              {name}
              <Icon name="external" />
            </a>
          ))}
        </p>
      </section>
      <System />
    </div>
  );
}
