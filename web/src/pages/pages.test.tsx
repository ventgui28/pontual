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
  '/stops?q=(Esta%C3%A7%C3%A3o&limit=100': [stopDetail],
  '/stops?q=nada&limit=100': [],
};

describe('map page', () => {
  it('lists the vehicles as an alternative to the map', async () => {
    stubApi(api);
    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));

    const table = await screen.findByRole('table', { name: 'Autocarros em circulação (1)' });
    expect(table).toHaveTextContent('Barreiro');
    expect(table).toHaveTextContent('18:40');
    expect(table).toHaveTextContent('24 km/h');
    expect(screen.queryByText(/dados de há/)).not.toBeInTheDocument();
  });

  it('filters by a line found in the search box', async () => {
    const fetch = stubApi(api);
    renderAt('/');
    await screen.findByRole('button', { name: 'autocarro v1' });

    fireEvent.change(screen.getByLabelText('Procurar linha ou paragem'), {
      target: { value: 'barreiro' },
    });
    fireEvent.click(await screen.findByRole('button', { name: '4600 Alcochete - Barreiro' }));

    const filter = screen.getByRole('combobox', { name: 'Linha' });
    expect(filter).toHaveValue('4600');
    expect(fetch).toHaveBeenCalledWith('/api/v1/vehicles?line_id=4600', expect.anything());

    fireEvent.change(filter, { target: { value: '' } });
    expect(filter).toHaveValue('');
  });

  it('finds stops in the search box and clears it with Escape', async () => {
    stubApi(api);
    renderAt('/');
    const box = screen.getByLabelText('Procurar linha ou paragem');

    fireEvent.change(box, { target: { value: 'escola' } });
    expect(await screen.findByRole('link', { name: 'Paragem Escola n.º 310009' })).toHaveAttribute(
      'href',
      '/paragens/310009',
    );

    fireEvent.keyDown(box, { key: 'Escape' });
    expect(box).toHaveValue('');
    expect(
      screen.queryByRole('link', { name: 'Paragem Escola n.º 310009' }),
    ).not.toBeInTheDocument();
  });

  it('describes the selected vehicle in the side panel', async () => {
    stubApi(api);
    renderAt('/');

    const detail = await screen.findByRole('region', { name: 'Autocarro selecionado' });

    expect(detail).toHaveTextContent('Alcochete → Barreiro');
    expect(detail).toHaveTextContent('há 4 segundos');
    expect(detail).toHaveTextContent('24 km/h');
    expect(screen.getByRole('link', { name: 'Ver linha 4600' })).toHaveAttribute(
      'href',
      '/linhas/4600',
    );
    expect(screen.getByText('Atrasos e estatísticas ilustrativos')).toBeInTheDocument();
  });

  it.each([
    [vehicles([], 600), 'Atenção: dados de há 10 minutos.'],
    [vehicles([], null), 'Ainda não há dados ao vivo.'],
  ])('warns about old or missing data', async (body, message) => {
    stubApi({ ...api, '/vehicles': body });

    renderAt('/');

    expect(await screen.findByText(message)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    expect(screen.getByText('Não há autocarros para mostrar neste momento.')).toBeInTheDocument();
  });

  it('says when the server cannot be reached', async () => {
    stubApi({});

    renderAt('/');
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));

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
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    const more = await screen.findByRole('button', { name: 'Mostrar mais autocarros' });
    expect(screen.getAllByRole('row')).toHaveLength(51);

    fireEvent.click(more);

    expect(screen.getAllByRole('row')).toHaveLength(61);
  });
});

describe('lines page', () => {
  const open = (name: string) => {
    fireEvent.click(screen.getByRole('tab', { name }));
  };

  it('opens the first line, with its real timetable and marked sample figures', async () => {
    stubApi(api);

    renderAt('/linhas');

    expect(
      await screen.findByRole('heading', { level: 2, name: /4600.*Alcochete.*Barreiro/ }),
    ).toBeInTheDocument();
    expect(await screen.findByText('19:05')).toBeInTheDocument();
    expect(screen.getByText('25 min', { selector: '.when' })).toBeInTheDocument();
    expect(screen.getByText(/Dados ilustrativos/)).toBeInTheDocument();
  });

  it('searches the list of lines', async () => {
    stubApi(api);
    renderAt('/linhas');
    await screen.findByRole('link', { name: /4600.*Alcochete → Barreiro/ });

    fireEvent.change(screen.getByLabelText('Pesquisar linha'), { target: { value: 'zzz' } });

    expect(screen.getByText('Nenhuma linha encontrada.')).toBeInTheDocument();
  });

  it('shows the stops and the vehicles in their tabs', async () => {
    stubApi(api);
    renderAt('/linhas/4600');
    await screen.findByRole('tablist');

    open('Paragens');
    expect(screen.getByText('Para Barreiro (1 paragens)')).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Escola' })).toHaveAttribute(
      'href',
      '/paragens/310009',
    );
    open('Percurso');
    fireEvent.click(await screen.findByRole('button', { name: 'autocarro v1' }));
    expect(screen.getByText(/Visto às 18:40 \(há/)).toBeInTheDocument();
  });

  it('opens a stop picked on the map', async () => {
    stubApi(api);
    renderAt('/linhas/4600');
    await screen.findByRole('tablist');
    open('Percurso');

    fireEvent.click(await screen.findByRole('button', { name: 'ponto 310009' }));

    expect(await screen.findByRole('heading', { level: 2, name: 'Escola' })).toBeInTheDocument();
  });

  it('remembers a favourite line', async () => {
    stubApi(api);
    renderAt('/linhas/4600');
    const star = await screen.findByRole('button', { name: 'Favoritar' });

    fireEvent.click(star);

    expect(star).toHaveAttribute('aria-pressed', 'true');
    expect(window.localStorage.getItem('pontual-favourite-lines')).toBe('["4600"]');
  });

  it('explains an unknown line', async () => {
    stubApi({});

    renderAt('/linhas/0000');

    expect(await screen.findByRole('alert')).toHaveTextContent('Não existe.');
  });
});

describe('stops page', () => {
  it('opens the first stop with its lines and next scheduled arrivals', async () => {
    stubApi(api);

    renderAt('/paragens');

    expect(await screen.findByRole('heading', { level: 2, name: 'Escola' })).toBeInTheDocument();
    expect(await screen.findByText('19:05')).toBeInTheDocument();
    expect(screen.getByText('≈ 25 min')).toBeInTheDocument();
    expect(screen.getAllByText('Sem informação')).toHaveLength(2);
    expect(screen.getByText(/Dados ilustrativos/)).toBeInTheDocument();
  });

  it('says when nothing matches', async () => {
    stubApi(api);
    renderAt('/paragens');

    fireEvent.change(screen.getByLabelText('Pesquisar paragem'), { target: { value: 'nada' } });

    expect(await screen.findAllByText('Nenhuma paragem encontrada.')).not.toHaveLength(0);
  });

  it('explains an unknown stop', async () => {
    stubApi({});

    renderAt('/paragens/999999');

    expect((await screen.findAllByRole('alert'))[0]).toHaveTextContent('Não existe.');
  });
});

describe('rankings and about pages', () => {
  it('ranks lines, switches to stops and says the figures are samples', async () => {
    stubApi(api);
    renderAt('/rankings');
    expect(await screen.findByRole('link', { name: '4600' })).toBeInTheDocument();
    expect(screen.getByText(/Valores ilustrativos/)).toBeInTheDocument();

    fireEvent.click(screen.getByRole('radio', { name: 'Paragens (pontualidade)' }));

    expect(screen.queryByRole('link', { name: '4600' })).not.toBeInTheDocument();
    expect(await screen.findAllByRole('link', { name: 'Escola' })).toHaveLength(2);
  });

  it('does not invent availability figures', () => {
    stubApi(api);
    renderAt('/sobre');

    expect(
      screen.getByText(/só serão medidas quando o site estiver publicado/),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'CC BY 4.0' })).toBeInTheDocument();
  });
});
