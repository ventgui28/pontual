import '@fontsource-variable/inter';
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';

import { App } from './App';
import './styles.css';
import './dashboard.css';
import './lines.css';
import './pages.css';
import './simple.css';

const root = document.getElementById('root');
if (!root) {
  throw new Error('Missing #root element');
}

createRoot(root).render(
  <StrictMode>
    <App />
  </StrictMode>,
);

// Only in the built app: in development it would get in the way of reloading.
if (import.meta.env.PROD && 'serviceWorker' in navigator) {
  window.addEventListener('load', () => {
    // Without it the app still works, only not offline.
    navigator.serviceWorker.register('/sw.js').catch(() => undefined);
  });
}
