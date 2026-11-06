import { defineConfig } from 'vite';
import react from '@vitejs/plugin-react';

export default defineConfig({
  plugins: [react()],
  // Forward /api requests to the Express backend so the browser sees one origin.
  server: { proxy: { '/api': 'http://localhost:5000' } },
});
