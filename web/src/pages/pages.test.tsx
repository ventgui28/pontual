import { fireEvent, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { MapViewProps } from '../components/MapView';
import { line, lineDetail, renderAt, stopDetail, stubApi, vehicle, vehicles } from '../test-utils';

// jsdom has no WebGL: a stand-in with one button per thing that can be clicked on the map.
vi.mock('../components/MapView', () => ({
  default: ({ label, vehicles = [], stops = [], onSelectVehicle, onSelectStop }: MapViewProps) => (
    <div aria-label={label}>
      {vehicles.map((v) => (
        <button key={v.id} type="button" onClick={() => onSelectVehicle?.(v.id)}>
          autocarro {v.id}
        </button>
      ))}
      {stops.map((s) => (
        <button key={s.id} type="button" onClick={() => onSelectStop?.(s.id)}>
          ponto {s.id}
        </button>
      ))}
    </div>
  ),
}));

afterEach(() => {
  vi.unstubAllGlobals();
});

const api = {
  '/lines': [line],
  '/lines/4600': lineDetail,
  '/vehicles': vehicles(),
  '/vehicles?line_id=4600': vehicles(),
  '/stops/310009': stopDetail,
  '/stops/310009/arrivals': {
    generated_at: '2026-12-19T18:40:00Z',
    stop_id: '310009',
    arrivals: [
      {
        trip_id: 't1',
        pattern_id: 'p1',
        line_id: '4600',
        headsign: 'Barreiro',
        scheduled_arrival: '2026-12-19T19:05:00Z',
      },
    ],
  },
  '/stops?q=escola': [stopDetail],
  '/stops?q=nada': [],
};

describe('map page', () => {
  it('lists the vehicles as an alternative to the map', async () => {
    stubApi(api);

    renderAt('/');

    const table = await screen.findByRole('table', { name: 'Autocarros em circulação (1)' });
    expect(table).toHaveTextContent('Barreiro');
    expect(table).toHaveTextContent('18:40');
    expect(table).toHaveTextContent('24 km/h');
    expect(screen.queryByText(/dados de há/)).not.toBeInTheDocument();
  });

  it('filters by line', async () => {
    const fetch = stubApi(api);
    renderAt('/');
    await screen.findByRole('option', { name: '4600 · Alcochete - Barreiro' });

    fireEvent.change(screen.getByLabelText('Filtrar por linha'), { target: { value: '4600' } });

    expect(await screen.findByRole('link', { name: 'Ver percurso e paragens' })).toHaveAttribute(
      'href',
      '/linhas/4600',
    );
    expect(fetch).toHaveBeenCalledWith('/api/v1/vehicles?line_id=4600', expect.anything());
  });

  it('describes the vehicle picked on the map', async () => {
    stubApi(api);
    renderAt('/');

    fireEvent.click(await screen.findByRole('button', { name: 'autocarro v1' }));

    expect(screen.getByText(/para Barreiro\. Visto às/)).toBeInTheDocument();
  });

  it.each([
    [vehicles([], 600), 'Atenção: dados de há 10 minutos.'],
    [vehicles([], null), 'Ainda não há dados ao vivo.'],
  ])('warns about old or missing data', async (body, message) => {
    stubApi({ ...api, '/vehicles': body });

    renderAt('/');

    expect(await screen.findByText(message)).toBeInTheDocument();
    expect(screen.getByText('Não há autocarros para mostrar neste momento.')).toBeInTheDocument();
  });

  it('says when the server cannot be reached', async () => {
    stubApi({});

    renderAt('/');

    expect(await screen.findByRole('alert')).toHaveTextContent('Não existe.');
    expect(screen.getByText(/Não foi possível atualizar os dados/)).toBeInTheDocument();
  });

  it('shows long lists in pages', async () => {
    const many = Array.from({ length: 60 }, (_, i) => ({
      ...vehicle,
      vehicle_id: `v${String(i)}`,
      line_id: null,
      headsign: null,
      speed_kmh: null,
    }));
    stubApi({ ...api, '/vehicles': vehicles(many) });
    renderAt('/');
    const more = await screen.findByRole('button', { name: 'Mostrar mais autocarros' });
    expect(screen.getAllByRole('row')).toHaveLength(51);

    fireEvent.click(more);

    expect(screen.getAllByRole('row')).toHaveLength(61);
  });
});

describe('line page', () => {
  it('shows the paths, stops and vehicles of the line', async () => {
    stubApi(api);

    renderAt('/linhas/4600');

    expect(await screen.findByText('Alcochete - Barreiro')).toBeInTheDocument();
    expect(screen.getByText('Para Barreiro (1 paragens)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Escola' })).toHaveAttribute(
      'href',
      '/paragens/310009',
    );
    fireEvent.click(await screen.findByRole('button', { name: 'autocarro v1' }));
    expect(screen.getByText(/para Barreiro\. Visto às/)).toBeInTheDocument();
  });

  it('opens a stop picked on the map', async () => {
    stubApi(api);
    renderAt('/linhas/4600');

    fireEvent.click(await screen.findByRole('button', { name: 'ponto 310009' }));

    expect(await screen.findByRole('heading', { level: 1, name: 'Escola' })).toBeInTheDocument();
  });

  it('explains an unknown line', async () => {
    stubApi({});

    renderAt('/linhas/0000');

    expect(await screen.findByRole('alert')).toHaveTextContent('Não existe.');
  });
});

describe('stop pages', () => {
  it('shows the lines and the next scheduled arrivals in Lisbon time', async () => {
    stubApi(api);

    renderAt('/paragens/310009');

    const table = await screen.findByRole('table', { name: 'Próximas passagens nesta paragem' });
    expect(table).toHaveTextContent('19:05');
    expect(table).toHaveTextContent('Barreiro');
    expect(screen.getAllByRole('link', { name: 'Linha 4600' })).toHaveLength(2);
  });

  it('searches stops by name', async () => {
    stubApi(api);
    renderAt('/paragens');

    fireEvent.change(screen.getByLabelText('Nome da paragem'), { target: { value: ' escola ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Procurar' }));

    expect(await screen.findByRole('link', { name: 'Escola' })).toBeInTheDocument();
    expect(screen.getByText('Paragens encontradas: 1.')).toBeInTheDocument();
  });

  it('says when nothing matches', async () => {
    stubApi(api);

    renderAt('/paragens?q=nada');

    expect(await screen.findByText('Nenhuma paragem encontrada.')).toBeInTheDocument();
  });
});
