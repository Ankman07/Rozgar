import '@testing-library/jest-dom/vitest';
import { cleanup } from '@testing-library/react';
import { afterEach, beforeEach, vi } from 'vitest';

// Testing Library only notices fake timers when a global called `jest` exists (it was written for Jest). Without
// this, any async helper (userEvent, findBy, waitFor) waits on a timer that the fake clock never fires, and the
// test hangs. This is the one method Testing Library calls, wired to Vitest's clock.
globalThis.jest = { advanceTimersByTime: (ms) => vi.advanceTimersByTime(ms) };

// Unmount whatever a test rendered, and forget anything it stored, so no test sees another test's page.
afterEach(() => {
  cleanup();
  window.localStorage.clear();
  vi.useRealTimers();
});

// Any real network call from a frontend test is a bug in the test: it would be slow, flaky and offline-hostile.
// Re-installed before EVERY test, so a fake that one test installs cannot leak into the next. Tests that need
// fetch replace it with their own fake after this runs.
beforeEach(() => {
  vi.stubGlobal('fetch', () => {
    throw new Error('A frontend test tried to use the real fetch. Stub it in the test (vi.stubGlobal).');
  });
});
