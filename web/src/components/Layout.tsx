import { NavLink, Outlet, useLocation } from 'react-router';

import { useStatus } from '../hooks/queries';
import { setTheme, useTheme } from '../lib/theme';
import { Attribution } from './Attribution';
import { Icon, type IconName } from './Icon';

const STALE_AFTER_S = 60;

const PAGES: { to: string; label: string; icon: IconName }[] = [
  { to: '/', label: 'Mapa ao vivo', icon: 'map' },
  { to: '/linhas', label: 'Linhas', icon: 'bus' },
  { to: '/paragens', label: 'Paragens', icon: 'pin' },
  { to: '/rankings', label: 'Rankings', icon: 'chart' },
  { to: '/sobre', label: 'Sobre', icon: 'info' },
];

function SystemStatus() {
  const status = useStatus();
  if (status.isPending) {
    return null;
  }
  const age = status.data?.data_age_s;
  let tone = 'warn';
  let text = 'Dados atrasados';
  if (status.isError) {
    [tone, text] = ['bad', 'Sem ligação'];
  } else if (typeof age === 'number' && age < STALE_AFTER_S) {
    [tone, text] = ['good', 'Sistema operacional'];
  }
  return (
    <p className={`system system-${tone}`}>
      <span aria-hidden="true" />
      {text}
    </p>
  );
}

function Logo() {
  return (
    <svg viewBox="0 0 64 48" aria-hidden="true" focusable="false">
      <path
        d="M22 3C9 6 2 16 3 27c2 13 15 21 29 18C17 43 9 33 10 22 11 13 15 7 22 3Z"
        fill="#ffd233"
      />
      <rect x="20" y="8" width="36" height="31" rx="7" fill="currentColor" />
      <path d="M25 14h26v11H25z" fill="var(--surface)" />
      <circle cx="28" cy="32" r="2.6" fill="var(--surface)" />
      <circle cx="48" cy="32" r="2.6" fill="var(--surface)" />
      <path d="M25 38h7v5h-7zM44 38h7v5h-7z" fill="currentColor" />
    </svg>
  );
}

export function Layout() {
  const dark = useTheme() === 'dark';
  const { pathname } = useLocation();
  // Dashboards use the whole window and place the attribution themselves.
  const wide = pathname === '/' || /^\/(linhas|paragens|rankings|sobre)/.test(pathname);
  return (
    <>
      <a className="skip" href="#conteudo">
        Saltar para o conteúdo
      </a>
      <header>
        <p className="brand">
          <Logo />
          <strong>Pontual</strong>
          <span>
            Carris
            <br />
            Metropolitana
          </span>
        </p>
        <nav aria-label="Principal">
          {PAGES.map((page) => (
            <NavLink key={page.to} to={page.to} end={page.to === '/'}>
              <Icon name={page.icon} />
              {page.label}
            </NavLink>
          ))}
        </nav>
        <button
          type="button"
          className="theme-toggle"
          aria-label={dark ? 'Ativar modo claro' : 'Ativar modo escuro'}
          onClick={() => {
            setTheme(dark ? 'light' : 'dark');
          }}
        >
          <Icon name="sun" />
          <Icon name="moon" />
        </button>
        <SystemStatus />
      </header>
      <main id="conteudo" tabIndex={-1} className={wide ? 'wide' : undefined}>
        <Outlet />
      </main>
      {!wide && <Attribution />}
    </>
  );
}
