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
        estimated_arrival: null,
      },
    ],
    estimates_available: true,
  },
  '/alerts?line_id=4600': { available: true, alerts: [] },
  '/alerts?line_id=4600&stop_id=310009': { available: true, alerts: [] },
  '/stops?q=escola': [stopDetail],
  '/stops?q=(Esta%C3%A7%C3%A3o&limit=100': [stopDetail],
  '/stops?q=nada&limit=100': [],
};

describe('map page', () => {
  it('lists the vehicles as an alternative to the map', async () => {
    stubApi(api);
    renderAt('/mapa');
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));

    const table = await screen.findByRole('table', { name: 'Autocarros em circulação (1)' });
    expect(table).toHaveTextContent('Barreiro');
    expect(table).toHaveTextContent('18:40');
    expect(table).toHaveTextContent('24 km/h');
    expect(screen.queryByText(/dados de há/)).not.toBeInTheDocument();
  });

  it('filters by a line found in the search box', async () => {
    const fetch = stubApi(api);
    renderAt('/mapa');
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
    renderAt('/mapa');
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
    renderAt('/mapa');

    const detail = await screen.findByRole('region', { name: 'Autocarro selecionado' });

    expect(detail).toHaveTextContent('Alcochete → Barreiro');
    expect(detail).toHaveTextContent('há 4 segundos');
    expect(detail).toHaveTextContent('24 km/h');
    expect(screen.getByRole('link', { name: 'Ver linha 4600' })).toHaveAttribute(
      'href',
      '/linhas/4600',
    );
    expect(detail).toHaveTextContent('Sem estimativa oficial');
  });

  it.each([
    [vehicles([], 600), 'Atenção: dados de há 10 minutos.'],
    [vehicles([], null), 'Ainda não há dados ao vivo.'],
  ])('warns about old or missing data', async (body, message) => {
    stubApi({ ...api, '/vehicles': body });

    renderAt('/mapa');

    expect(await screen.findByText(message)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Lista' }));
    expect(screen.getByText('Não há autocarros para mostrar neste momento.')).toBeInTheDocument();
  });

  it('says when the server cannot be reached', async () => {
    stubApi({});

    renderAt('/mapa');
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
    renderAt('/mapa');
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

  it('opens the first line on its real timetable', async () => {
    stubApi(api);

    renderAt('/linhas');

    expect(
      await screen.findByRole('heading', { level: 2, name: /4600.*Alcochete.*Barreiro/ }),
    ).toBeInTheDocument();
    expect(await screen.findByText('19:05')).toBeInTheDocument();
    expect(screen.getByText('25 min', { selector: '.when' })).toBeInTheDocument();
    expect(await screen.findByText('1 autocarro em circulação agora')).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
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
    expect(window.localStorage.getItem('pontual-favourites')).toBe('[{"type":"line","id":"4600"}]');
    window.localStorage.clear();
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
    expect(await screen.findByText('Horário previsto: 19:05')).toBeInTheDocument();
    expect(screen.getByText('25 min', { selector: '.wait' })).toBeInTheDocument();
    expect(screen.getByText('Sem informação')).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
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

describe('statistics and about pages', () => {
  it('draws no conclusions without data', async () => {
    stubStats({ ...statRows('x'), passages: 3, rows: [] });
    renderAt('/estatisticas');

    expect(
      await screen.findByRole('heading', { name: 'Ainda sem dados suficientes' }),
    ).toBeInTheDocument();
    expect(screen.queryByText(/%/)).not.toBeInTheDocument();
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

describe('home and favourites pages', () => {
  const near = '/stops?bbox=-8.968,38.744,-8.952,38.756&limit=100';

  const locate = (answer: 'found' | 'refused') => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (found: PositionCallback, refused: PositionErrorCallback) => {
          if (answer === 'found') {
            found({ coords: { latitude: 38.75, longitude: -8.96 } } as GeolocationPosition);
          } else {
            refused({} as GeolocationPositionError);
          }
        },
      },
    });
  };

  afterEach(() => {
    window.localStorage.clear();
  });

  it('shows the next buses near the person, only after being asked', async () => {
    locate('found');
    const fetch = stubApi({ ...api, [near]: [stopDetail] });
    renderAt('/');
    expect(fetch).not.toHaveBeenCalledWith(`/api/v1${near}`, expect.anything());

    fireEvent.click(screen.getByRole('button', { name: 'Usar a minha localização' }));

    expect(await screen.findByRole('link', { name: 'Escola' })).toBeInTheDocument();
    expect(await screen.findByText('25 min')).toBeInTheDocument();
    expect(screen.getByText('a cerca de 10 m')).toBeInTheDocument();
  });

  it('says so when the location is refused', () => {
    locate('refused');
    stubApi(api);
    renderAt('/');

    fireEvent.click(screen.getByRole('button', { name: 'Usar a minha localização' }));

    expect(screen.getByText(/Não foi possível obter a tua localização/)).toBeInTheDocument();
  });

  it('names, reorders and removes favourites, keeping what was saved before', async () => {
    window.localStorage.setItem('pontual-favourite-stops', '["310009"]');
    window.localStorage.setItem('pontual-favourite-lines', '["4600"]');
    stubApi(api);
    renderAt('/favoritos');
    expect(await screen.findByRole('link', { name: 'Escola' })).toBeInTheDocument();

    fireEvent.change(screen.getAllByLabelText('Nome')[0] as HTMLElement, {
      target: { value: 'Casa' },
    });
    expect(screen.getByRole('link', { name: 'Casa' })).toBeInTheDocument();

    fireEvent.click(screen.getByRole('button', { name: 'Descer Casa' }));
    expect(JSON.parse(window.localStorage.getItem('pontual-favourites') ?? '')).toEqual([
      { type: 'line', id: '4600' },
      { type: 'stop', id: '310009', name: 'Casa' },
    ]);

    fireEvent.click(screen.getByRole('button', { name: 'Remover Casa' }));
    expect(screen.queryByRole('link', { name: 'Casa' })).not.toBeInTheDocument();
  });
});

describe('official estimates, alerts and when to leave', () => {
  const late = {
    ...api['/stops/310009/arrivals'],
    arrivals: [
      {
        ...api['/stops/310009/arrivals'].arrivals[0],
        estimated_arrival: '2026-12-19T19:08:00Z',
      },
    ],
  };
  const alerts = {
    available: true,
    alerts: [
      {
        id: 'a',
        header: 'Desvio na linha 4600',
        description: 'Obras na via.',
        effect: 'DETOUR',
        line_ids: ['4600'],
        stop_ids: [],
      },
    ],
  };

  afterEach(() => {
    window.localStorage.clear();
  });

  it('shows the official estimate, how late it is, and the alerts', async () => {
    stubApi({
      ...api,
      '/stops/310009/arrivals': late,
      '/alerts?line_id=4600&stop_id=310009': alerts,
    });

    renderAt('/paragens/310009');

    expect(
      await screen.findByText('Estimativa oficial · previsto 19:05, 3 min depois'),
    ).toBeInTheDocument();
    expect(screen.getByText('28 min', { selector: '.wait' })).toBeInTheDocument();
    expect(await screen.findByText('Desvio na linha 4600')).toBeInTheDocument();
  });

  it('says when to leave, as an estimate', async () => {
    vi.stubGlobal('navigator', {
      geolocation: {
        getCurrentPosition: (found: PositionCallback) => {
          found({ coords: { latitude: 38.75, longitude: -8.96 } } as GeolocationPosition);
        },
      },
    });
    stubApi({ ...api, '/stops/310009/arrivals': late });
    renderAt('/paragens/310009');

    fireEvent.click(
      await screen.findByRole('button', { name: 'Calcular com a minha localização' }),
    );

    // 28 minutes to the bus, 1 to walk, 3 of margin.
    expect(await screen.findByText('Deves sair dentro de 24 minutos.')).toBeInTheDocument();
    expect(screen.getByText(/São estimativas, não garantias/)).toBeInTheDocument();
  });

  it('says when the alerts cannot be had', async () => {
    stubApi({ ...api, '/alerts?line_id=4600': { available: false, alerts: [] } });

    renderAt('/linhas/4600');

    expect(
      await screen.findByText('Não foi possível obter os avisos de serviço.'),
    ).toBeInTheDocument();
  });

  it('shows only the favourite lines on the map until asked for all', async () => {
    window.localStorage.setItem('pontual-favourites', '[{"type":"line","id":"9999"}]');
    stubApi(api);
    renderAt('/mapa');
    fireEvent.click(await screen.findByRole('button', { name: 'Todos os autocarros' }));

    expect(await screen.findByRole('button', { name: 'autocarro v1' })).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'As minhas linhas' }));
    expect(screen.queryByRole('button', { name: 'autocarro v1' })).not.toBeInTheDocument();
  });
});

describe('installable app', () => {
  afterEach(() => {
    vi.unstubAllGlobals();
  });

  it('warns that what is on screen may be old when there is no network', async () => {
    stubApi(api);
    vi.stubGlobal('navigator', { onLine: false });

    renderAt('/mais');

    expect(await screen.findByText(/Estás sem ligação à internet/)).toBeInTheDocument();
    expect(screen.getByRole('heading', { name: 'Instalar no telemóvel' })).toBeInTheDocument();
  });
});

function statRows(key: string) {
  return {
    first: '2026-12-13',
    last: '2026-12-19',
    min_samples: 20,
    passages: 50,
    rows: [{ key, n: 50, avg_delay_s: 120, pct_on_time: 80 }],
  };
}

/** The statistics paths carry dates, so they are matched by their start. */
function stubStats(body: object) {
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string) =>
      Promise.resolve(
        new Response(JSON.stringify(url.includes('/stats/') ? body : { data_age_s: 1 })),
      ),
    ),
  );
}

describe('statistics and late buses', () => {
  it('shows punctuality once there is enough data', async () => {
    stubStats(statRows('4600'));

    renderAt('/estatisticas');

    expect(await screen.findByText('Linhas mais pontuais')).toBeInTheDocument();
    expect(screen.getAllByText('2 min atrasado').length).toBeGreaterThan(0);
  });

  it('suggests another bus to the same place when one is very late', async () => {
    const [first] = api['/stops/310009/arrivals'].arrivals;
    const late = { ...first, estimated_arrival: '2026-12-19T19:30:00Z' };
    const other = { ...first, trip_id: 'other', scheduled_arrival: '2026-12-19T19:10:00Z' };
    stubApi({
      ...api,
      '/stops/310009/arrivals': { ...api['/stops/310009/arrivals'], arrivals: [other, late] },
    });

    renderAt('/paragens/310009');

    expect(await screen.findByText(/vem 25 min atrasado/)).toBeInTheDocument();
  });
});
