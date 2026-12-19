import { render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import { App } from './App';
import { renderAt, stubApi } from './test-utils';

vi.mock('./components/MapView', () => ({ default: () => null }));

afterEach(() => {
  vi.unstubAllGlobals();
});

describe('App', () => {
  it('shows the map page and the data attribution', () => {
    stubApi({});

    render(<App />);

    expect(screen.getByRole('heading', { level: 1, name: 'Autocarros ao vivo' })).toBeVisible();
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeInTheDocument();
  });

  it.each([
    ['/sobre', 'Sobre o Pontual'],
    ['/nada', 'Página não encontrada'],
  ])('routes %s', (path, heading) => {
    renderAt(path);

    expect(screen.getByRole('heading', { level: 1, name: heading })).toBeInTheDocument();
  });
});
