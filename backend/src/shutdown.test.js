import http from 'node:http';
import { describe, expect, it, vi } from 'vitest';
import { createShutdown } from './shutdown.js';

const silent = () => {};

describe('createShutdown with a fake server', () => {
  const fakeServer = () => {
    const server = { closed: false, idleClosed: false };
    server.close = (callback) => {
      server.closed = true;
      setImmediate(callback);
    };
    server.closeIdleConnections = () => {
      server.idleClosed = true;
    };
    return server;
  };

  it('stops the server, closes what it was given in order, and exits with 0', async () => {
    const order = [];
    const server = fakeServer();
    const exit = vi.fn((code) => order.push(`exit ${code}`));
    const shutdown = createShutdown({
      server,
      closers: [async () => order.push('redis'), async () => order.push('mongo')],
      exit,
      log: silent,
    });

    await shutdown('SIGTERM');

    expect(server.closed).toBe(true);
    expect(server.idleClosed).toBe(true);
    expect(order).toEqual(['redis', 'mongo', 'exit 0']);
  });

  it('carries on closing the rest when one closer fails, and still exits 0', async () => {
    const order = [];
    const shutdown = createShutdown({
      server: fakeServer(),
      closers: [async () => { throw new Error('redis would not close'); }, async () => order.push('mongo')],
      exit: (code) => order.push(`exit ${code}`),
      log: silent,
    });
    await shutdown('SIGTERM');
    expect(order).toEqual(['mongo', 'exit 0']);
  });

  it('does nothing the second time it is called (a second signal while shutting down)', async () => {
    const exit = vi.fn();
    const server = fakeServer();
    const close = vi.spyOn(server, 'close');
    const shutdown = createShutdown({ server, exit, log: silent });
    await shutdown('SIGTERM');
    await shutdown('SIGTERM');
    expect(close).toHaveBeenCalledTimes(1);
    expect(exit).toHaveBeenCalledTimes(1);
  });

  it('exits with 1 after the timeout when the server will not finish closing (a request that never ends)', async () => {
    vi.useFakeTimers();
    try {
      const exit = vi.fn();
      const server = { close: () => {}, closeIdleConnections: () => {} }; // never calls back
      const shutdown = createShutdown({ server, exit, timeoutMs: 10_000, log: silent });

      shutdown('SIGTERM'); // not awaited: it is stuck, which is the point
      await vi.advanceTimersByTimeAsync(9_999);
      expect(exit).not.toHaveBeenCalled();
      await vi.advanceTimersByTimeAsync(2);
      expect(exit).toHaveBeenCalledWith(1);
    } finally {
      vi.useRealTimers();
    }
  });

  it('cancels the forced exit once the clean shutdown has finished', async () => {
    vi.useFakeTimers();
    try {
      const exit = vi.fn();
      const shutdown = createShutdown({ server: { close: (cb) => cb(), closeIdleConnections() {} }, exit, timeoutMs: 10_000, log: silent });
      await shutdown('SIGTERM');
      expect(exit).toHaveBeenCalledTimes(1);
      expect(exit).toHaveBeenCalledWith(0);
      await vi.advanceTimersByTimeAsync(20_000);
      expect(exit).toHaveBeenCalledTimes(1); // the 10 s timer was cleared: no second, forced exit
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('createShutdown with a real HTTP server', () => {
  it('lets a request that is already running finish, refuses new connections, then exits', async () => {
    let releaseRequest;
    const requestStarted = new Promise((resolve) => {
      globalThis.__notifyStarted = resolve;
    });
    const server = http.createServer((req, res) => {
      globalThis.__notifyStarted();
      releaseRequest = () => res.end('finished normally'); // the handler waits until the test says so
    });
    await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve));
    const { port } = server.address();

    const events = [];
    const shutdown = createShutdown({
      server,
      closers: [async () => events.push('closers ran')],
      exit: (code) => events.push(`exit ${code}`),
      log: silent,
    });

    // 1. A slow request starts and is being handled.
    const inFlight = fetch(`http://127.0.0.1:${port}/slow`).then((response) => response.text());
    await requestStarted;

    // 2. The shutdown begins while it is running.
    const shutdownDone = shutdown('SIGTERM');
    await new Promise((resolve) => setImmediate(resolve));
    expect(events).toEqual([]); // not finished: it is waiting for the request

    // 3. A NEW connection is refused, because the server no longer listens.
    await expect(fetch(`http://127.0.0.1:${port}/new`, { signal: AbortSignal.timeout(2000) })).rejects.toThrow();

    // 4. The running request is allowed to finish, with its real answer.
    releaseRequest();
    expect(await inFlight).toBe('finished normally');

    // 5. Only then does the shutdown close things and exit.
    await shutdownDone;
    expect(events).toEqual(['closers ran', 'exit 0']);
    delete globalThis.__notifyStarted;
  });
});
