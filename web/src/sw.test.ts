import { describe, expect, it, vi } from 'vitest';

import source from '../sw.js?raw';

type Listener = (event: unknown) => void;

function load() {
  const listeners = new Map<string, Listener>();
  const self = {
    location: { origin: 'https://pontual.test' },
    addEventListener: (type: string, listener: Listener) => listeners.set(type, listener),
  };
  const caches = { match: vi.fn(() => Promise.resolve('stored')) };
  const network = vi.fn(() => Promise.reject(new Error('offline')));
  const code = source.replace('/*__FILES__*/', "'/index.html', '/assets/app.js'");
  // eslint-disable-next-line @typescript-eslint/no-implied-eval -- runs the worker with fake globals
  const run = new Function('self', 'caches', 'fetch', code) as (...globals: unknown[]) => void;
  run(self, caches, network);
  return (path: string, mode = 'cors') => {
    const respondWith = vi.fn<(response: Promise<unknown>) => void>();
    listeners.get('fetch')?.({
      request: { method: 'GET', url: `https://pontual.test${path}`, mode },
      respondWith,
    });
    return respondWith.mock.calls[0]?.[0];
  };
}

describe('service worker', () => {
  it('never answers for the data, so nothing old is shown as current', () => {
    const request = load();

    expect(request('/api/v1/vehicles')).toBeUndefined();
    expect(request('/api/v1/stops/1/arrivals')).toBeUndefined();
  });

  it('serves the stored page and files without a network', async () => {
    const request = load();

    await expect(request('/favoritos', 'navigate')).resolves.toBe('stored');
    await expect(request('/assets/app.js')).resolves.toBe('stored');
    expect(request('/assets/unknown.js')).toBeUndefined();
  });
});
