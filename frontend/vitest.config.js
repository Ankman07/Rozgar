import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.js';

// Reuses the Vite config (the React plugin) so tests compile the code the way the app does.
export default mergeConfig(
  viteConfig,
  defineConfig({
    test: {
      environment: 'jsdom',
      setupFiles: ['./src/test/setup.js'],
      include: ['src/**/*.test.{js,jsx}'],
      css: false, // CSS modules are not needed to check behavior
      retry: 0, // a test that passes on the second try is a flaky test
      restoreMocks: true,
    },
  })
);
