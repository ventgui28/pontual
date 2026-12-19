import { NavLink, Outlet } from 'react-router';

import { Attribution } from './Attribution';

export function Layout() {
  return (
    <>
      <a className="skip" href="#conteudo">
        Saltar para o conteúdo
      </a>
      <header>
        <p className="brand">Pontual</p>
        <nav aria-label="Principal">
          <NavLink to="/">Mapa</NavLink>
          <NavLink to="/paragens">Paragens</NavLink>
          <NavLink to="/sobre">Sobre</NavLink>
        </nav>
      </header>
      <main id="conteudo" tabIndex={-1}>
        <Outlet />
      </main>
      <Attribution />
    </>
  );
}
