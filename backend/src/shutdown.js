// Stops the server cleanly when the platform says so (SIGTERM, which every deploy sends to the old instance).
// In order: stop accepting new connections, let the requests that are already running finish, close what the app
// holds open (Redis, MongoDB), and exit. If that has not finished after `timeoutMs`, exit anyway, because a platform
// will kill the process soon after and a hung request must not keep an old version alive forever.
//
// Everything it touches is passed in, so the logic can be tested with a fake server and a fake exit.
export const createShutdown = ({ server, closers = [], exit = process.exit, timeoutMs = 10_000, log = console.log } = {}) => {
  let started = false;

  return async (signal) => {
    if (started) return; // a second signal while shutting down changes nothing
    started = true;
    log(`${signal} received: no new connections, finishing the requests that are running`);

    // The forced exit. It is not unref'd: if the clean shutdown hangs, this is what ends the process.
    const forced = setTimeout(() => {
      log(`shutdown did not finish in ${timeoutMs} ms: exiting anyway`);
      exit(1);
    }, timeoutMs);

    try {
      await new Promise((resolve) => {
        // close() stops listening and calls back when the last connection has ended.
        server.close(() => resolve());
        // Connections that are open but idle (a browser keeping a connection alive) would hold close() open for no
        // reason. Requests that are running are not idle, so they are left alone.
        server.closeIdleConnections?.();
      });
      for (const close of closers) {
        try {
          await close();
        } catch (err) {
          log(`shutdown: closing something failed (${err?.name ?? 'Error'}), carrying on`);
        }
      }
      clearTimeout(forced);
      log('shutdown complete');
      exit(0);
    } catch (err) {
      clearTimeout(forced);
      log(`shutdown failed (${err?.name ?? 'Error'})`);
      exit(1);
    }
  };
};
