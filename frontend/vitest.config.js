import { defineConfig, mergeConfig } from 'vitest/config';
import viteConfig from './vite.config.js';

// Reuses the Vite config (the React plugin) so tests compile the code the way the app does. The Vite config is a
// function of the mode, so it is called with the test mode (which is not a production build, so nothing is checked).
export default defineConfig((env) =>
  mergeConfig(
    viteConfig(env),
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
  )
);
