// Returns a function that logs a warning at most once per `intervalMs`, however often it is called.
// During a Redis outage every request would otherwise write its own log line. Calls that are skipped are
// counted and mentioned in the next line that is written.
export const createThrottledWarn = (write, { intervalMs = 30_000, now = Date.now } = {}) => {
  let lastWrittenAt = Number.NEGATIVE_INFINITY;
  let suppressed = 0;

  return (message) => {
    const time = now();
    if (time - lastWrittenAt < intervalMs) {
      suppressed += 1;
      return false;
    }
    write(suppressed > 0 ? `${message} (${suppressed} similar warnings suppressed since the last one)` : message);
    lastWrittenAt = time;
    suppressed = 0;
    return true;
  };
};
