// How long does the Turnstile check add to a request? Calls verifyTurnstile 20 times, one after another, and
// prints the median, p95 and maximum round trip.
//
//   node benchmarks/turnstileLatency.js
//
// What it does: real HTTPS calls to Cloudflare's siteverify endpoint, with Cloudflare's published ALWAYS-PASS TEST
// secret and the dummy token that Cloudflare's test site keys produce. The secret is fixed in this file on
// purpose: the script ignores TURNSTILE_SECRET_KEY, so it can never send a real key anywhere. It touches no
// database and no Redis, so the localhost-only guards for those do not apply.
//
// What the number means (and does not): one machine on one internet connection, sequential calls, a test secret.
// A real secret could be answered slower or faster, and a real visitor's request adds this on top of its own time.
import { percentile, median } from './lib.js';
import { createVerifyTurnstile } from '../src/services/turnstile.js';
import { DEFAULT_VERIFY_URL, TEST_SECRETS } from '../src/config/turnstile.js';
import { isMainModule } from '../src/utils/safety.js';

const CALLS = 20;
const DUMMY_TOKEN = 'XXXX.DUMMY.TOKEN.XXXX'; // what Cloudflare's test site keys produce

const main = async () => {
  const warnings = [];
  const verify = createVerifyTurnstile({
    fetchFn: (...args) => fetch(...args),
    secret: TEST_SECRETS.alwaysPass,
    allowedHostnames: ['localhost'],
    timeoutMs: 5000, // longer than the API's 3 s, so a slow call is measured instead of cut off
    verifyUrl: DEFAULT_VERIFY_URL,
    enforceAction: false, // test secrets return a dummy hostname and no action
    enforceHostname: false,
    warn: (message) => warnings.push(message),
  });

  const times = [];
  let failures = 0;
  for (let i = 0; i < CALLS; i += 1) {
    const started = performance.now();
    const result = await verify({ token: DUMMY_TOKEN, expectedAction: 'login' });
    times.push(performance.now() - started);
    if (!result.ok) failures += 1;
  }

  // Node closes an idle connection after a few seconds, so on a quiet site a login pays for a new connection
  // (DNS and TLS) again. Wait longer than that between calls to measure it.
  const IDLE_CALLS = 3;
  const IDLE_GAP_MS = 8000;
  const afterIdle = [];
  for (let i = 0; i < IDLE_CALLS; i += 1) {
    await new Promise((resolve) => setTimeout(resolve, IDLE_GAP_MS));
    const started = performance.now();
    const result = await verify({ token: DUMMY_TOKEN, expectedAction: 'login' });
    afterIdle.push(performance.now() - started);
    if (!result.ok) failures += 1;
  }

  const f = (n) => n.toFixed(1);
  console.log(`Calls: ${CALLS} sequential, to ${DEFAULT_VERIFY_URL} with the always-pass test secret`);
  console.log(`Date: ${new Date().toISOString()}`);
  console.log(`Median ${f(median(times))} ms, p95 ${f(percentile(times, 95))} ms, max ${f(Math.max(...times))} ms, min ${f(Math.min(...times))} ms`);
  console.log(`First call ${f(times[0])} ms (includes opening the connection); the other ${CALLS - 1}: median ${f(median(times.slice(1)))} ms`);
  console.log(`After ${IDLE_GAP_MS / 1000} s idle (${IDLE_CALLS} calls): ${afterIdle.map(f).join(', ')} ms`);
  console.log(`Failed or unavailable: ${failures} of ${CALLS + IDLE_CALLS}`);
  if (warnings.length > 0) console.log(`Warnings: ${warnings.slice(0, 3).join(' | ')}`);
  console.log(`All times (ms): ${times.map(f).join(', ')}`);
  if (failures > 0) process.exitCode = 1;
};

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
