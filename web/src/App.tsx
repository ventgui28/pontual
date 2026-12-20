import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState } from 'react';
import { BrowserRouter, Route, Routes } from 'react-router';

import { ApiError } from './api/client';
import { Layout } from './components/Layout';
import { AboutPage } from './pages/AboutPage';
import { LinesPage } from './pages/LinesPage';
import { MapPage } from './pages/MapPage';
import { NotFoundPage } from './pages/NotFoundPage';
import { RankingsPage } from './pages/RankingsPage';
import { StopsPage } from './pages/StopsPage';

export function AppRoutes() {
  return (
    <Routes>
      <Route element={<Layout />}>
        <Route index element={<MapPage />} />
        <Route path="linhas" element={<LinesPage />} />
        <Route path="rankings" element={<RankingsPage />} />
        <Route path="linhas/:lineId" element={<LinesPage />} />
        <Route path="paragens" element={<StopsPage />} />
        <Route path="paragens/:stopId" element={<StopsPage />} />
        <Route path="sobre" element={<AboutPage />} />
        <Route path="*" element={<NotFoundPage />} />
      </Route>
    </Routes>
  );
}

/** Asking again does not help with a 4xx, and hammers the rate limit. */
function retry(failures: number, error: Error): boolean {
  return !(error instanceof ApiError && error.status < 500) && failures < 2;
}

export function App() {
  const [client] = useState(() => new QueryClient({ defaultOptions: { queries: { retry } } }));
  return (
    <QueryClientProvider client={client}>
      <BrowserRouter>
        <AppRoutes />
      </BrowserRouter>
    </QueryClientProvider>
  );
}
