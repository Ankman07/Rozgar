import { defineConfig, loadEnv } from 'vite';
import react from '@vitejs/plugin-react';
import { assertProductionEnv } from './src/utils/productionEnv.js';

// `npm run build:prod` (what Vercel runs, see vercel.json) is a PRODUCTION build: it refuses to finish unless the
// API address and the Turnstile site key are set properly, because Vite writes them into the bundle and a bundle
// without them is silently broken. `npm run build` (used by CI and before every commit) uses --mode ci and does not
// check, because those builds are never deployed.
export default defineConfig(({ command, mode }) => {
  if (command === 'build' && mode === 'production') {
    assertProductionEnv(loadEnv(mode, process.cwd(), 'VITE_'));
  }

  return {
    plugins: [react()],
    // Forward /api requests to the Express backend so the browser sees one origin.
    server: { proxy: { '/api': 'http://localhost:5000' } },
  };
});
