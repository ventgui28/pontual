import react from '@vitejs/plugin-react';
import { createHash } from 'node:crypto';
import { readdirSync, readFileSync } from 'node:fs';
import type { Plugin } from 'vite';
import { defineConfig } from 'vitest/config';

// The API runs apart (python -m pontual.api); in development Vite forwards to it.
const proxy = { '/api': 'http://127.0.0.1:8000' };

/** Writes sw.js with the list of files of this build, so that the app opens without a network. */
function serviceWorker(): Plugin {
  return {
    name: 'pontual-service-worker',
    apply: 'build',
    generateBundle(_, bundle) {
      const files = [
        '/index.html',
        ...readdirSync('public').map((name) => `/${name}`),
        ...Object.keys(bundle)
          // Of the fonts, only the alphabet used in Portuguese.
          .filter((name) => !name.endsWith('.woff2') || name.includes('-latin-'))
          .filter((name) => name !== 'index.html')
          .map((name) => `/${name}`),
      ].sort();
      const template = readFileSync('sw.js', 'utf8');
      const version = createHash('sha256')
        .update(template + files.join())
        .digest('hex')
        .slice(0, 12);
      this.emitFile({
        type: 'asset',
        fileName: 'sw.js',
        source: template
          .replace('__VERSION__', version)
          .replace('/*__FILES__*/', files.map((file) => JSON.stringify(file)).join()),
      });
    },
  };
}

export default defineConfig({
  plugins: [react(), serviceWorker()],
  server: { proxy },
  preview: { proxy },
  worker: { format: 'es' },
  test: {
    environment: 'jsdom',
    setupFiles: ['./src/test-setup.ts'],
    include: ['src/**/*.test.{ts,tsx}'],
  },
});
