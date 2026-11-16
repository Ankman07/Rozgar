// A smoke test for a running API: does it answer, is it configured the way production needs?
//
//   node scripts/smokeTest.js <API_BASE_URL> <FRONTEND_ORIGIN>
//   node scripts/smokeTest.js https://rozgar-api.example https://rozgar-demo.example
//   node scripts/smokeTest.js http://localhost:5000 http://localhost:5173        (a local API)
//
// It sends only GET and OPTIONS requests. It registers nothing, logs in as nobody, sends no body and no token, and
// prints nothing secret (it has nothing secret to print). It has no dependencies (Node 20's fetch).
//
// Exit code 0 when every check passes, 1 when any fails. A failed check says why; it is never hidden by editing the
// check. The response times at the end measure ONE machine's network path to the server, not what other people see.
import { pathToFileURL } from 'node:url';
import { corsAllowsOrigin, hasRateLimitHeaders, isNotFoundShape, isPageEnvelope, median, missingSecurityHeaders, normalizeBaseUrl } from './smokeTest.lib.js';

const EVIL_ORIGIN = 'https://evil.example';
const TIMING_REQUESTS = 20;

const run = async (apiArg, frontendArg) => {
  const api = normalizeBaseUrl(apiArg, 'API_BASE_URL');
  const frontend = normalizeBaseUrl(frontendArg, 'FRONTEND_ORIGIN');
  const results = [];

  // A check is a function that returns normally when it passes and throws an Error (with the reason) when it fails.
  const check = async (name, fn) => {
    try {
      const note = await fn();
      results.push({ name, ok: true });
      console.log(`PASS  ${name}${note ? ` (${note})` : ''}`);
    } catch (err) {
      results.push({ name, ok: false });
      console.log(`FAIL  ${name}: ${err.message}`);
    }
  };
  const expect = (condition, message) => {
    if (!condition) throw new Error(message);
  };

  // GET or OPTIONS only. Anything else is refused here, so no later edit can make this script write to the server.
  const call = async (method, path, headers = {}) => {
    if (method !== 'GET' && method !== 'OPTIONS') throw new Error(`the smoke test only sends GET and OPTIONS, not ${method}`);
    const started = performance.now();
    const response = await fetch(`${api}${path}`, { method, headers, redirect: 'manual', signal: AbortSignal.timeout(90_000) });
    const text = await response.text();
    let body = null;
    try {
      body = JSON.parse(text);
    } catch {
      // not JSON
    }
    return { status: response.status, headers: response.headers, body, ms: performance.now() - started };
  };

  console.log(`API:      ${api}\nFRONTEND: ${frontend}\n`);

  await check('GET /api/health answers 200 { status: "ok" }', async () => {
    const r = await call('GET', '/api/health');
    expect(r.status === 200, `got HTTP ${r.status}`);
    expect(r.body?.status === 'ok', 'the body is not { status: "ok" }');
  });

  await check('GET /api/ready answers 200 { status: "ready" } (the database is connected)', async () => {
    const r = await call('GET', '/api/ready');
    expect(r.status === 200, `got HTTP ${r.status}${r.status === 503 ? ' (not_ready: the API is up but cannot reach its database)' : ''}`);
    expect(r.body?.status === 'ready', 'the body is not { status: "ready" }');
    expect(Object.keys(r.body).length === 1, 'the body has more than the status field');
  });

  await check('an unknown route answers the JSON 404', async () => {
    const r = await call('GET', '/api/this-route-does-not-exist');
    expect(r.status === 404, `got HTTP ${r.status}`);
    expect(isNotFoundShape(r.body), 'the body is not the JSON { error: "Route not found..." } shape');
    expect((r.headers.get('content-type') ?? '').includes('application/json'), 'the content type is not JSON');
  });

  let firstList;
  await check('GET /api/jobs returns the paginated shape { data, page, limit, total, totalPages }', async () => {
    firstList = await call('GET', '/api/jobs?limit=1');
    expect(firstList.status === 200, `got HTTP ${firstList.status}`);
    expect(isPageEnvelope(firstList.body), 'the body is not the paginated shape');
    return `total ${firstList.body.total}, X-Cache ${firstList.headers.get('x-cache') ?? 'none'}`;
  });

  await check('a repeated GET /api/jobs shows X-Cache: HIT (the cache works)', async () => {
    const again = await call('GET', '/api/jobs?limit=1');
    const value = again.headers.get('x-cache');
    expect(again.status === 200, `got HTTP ${again.status}`);
    expect(value === 'HIT', `X-Cache is ${value ?? 'missing'}${value === 'BYPASS' ? ': Redis is off or unreachable (the API still works, without a cache)' : ''}`);
  });

  await check('a protected route without a token answers 401', async () => {
    const r = await call('GET', '/api/auth/me');
    expect(r.status === 401, `got HTTP ${r.status}`);
    expect(r.body?.error === 'Authentication required', 'the body is not the generic 401 message');
  });

  await check(`CORS preflight from the frontend origin (${frontend}) is allowed`, async () => {
    const r = await call('OPTIONS', '/api/jobs', { Origin: frontend, 'Access-Control-Request-Method': 'GET' });
    expect(r.status === 204 || r.status === 200, `got HTTP ${r.status}`);
    expect(corsAllowsOrigin(r.headers, frontend), `Access-Control-Allow-Origin is ${r.headers.get('access-control-allow-origin') ?? 'missing'}: check CORS_ORIGIN (exact origin, no trailing slash)`);
  });

  await check(`CORS preflight from ${EVIL_ORIGIN} gets no allow header`, async () => {
    const r = await call('OPTIONS', '/api/jobs', { Origin: EVIL_ORIGIN, 'Access-Control-Request-Method': 'GET' });
    expect(!corsAllowsOrigin(r.headers, EVIL_ORIGIN), `the API allowed ${EVIL_ORIGIN} (Access-Control-Allow-Origin: ${r.headers.get('access-control-allow-origin')})`);
    expect(!r.headers.get('access-control-allow-origin'), 'an Access-Control-Allow-Origin header was sent to an origin that is not allowed');
  });

  await check('a normal GET from the frontend origin is readable by it, and one from the wrong origin is not', async () => {
    const good = await call('GET', '/api/jobs?limit=1', { Origin: frontend });
    const bad = await call('GET', '/api/jobs?limit=1', { Origin: EVIL_ORIGIN });
    expect(corsAllowsOrigin(good.headers, frontend), 'the frontend origin is not allowed on a normal response');
    expect(!bad.headers.get('access-control-allow-origin'), `${EVIL_ORIGIN} got an allow header on a normal response`);
  });

  await check('the API sends the security headers (helmet) and does not announce itself', async () => {
    const r = await call('GET', '/api/health');
    const missing = missingSecurityHeaders(r.headers);
    expect(missing.length === 0, `missing: ${missing.join(', ')}`);
  });

  await check('a normal response carries the RateLimit and RateLimit-Policy headers', async () => {
    const r = await call('GET', '/api/jobs?limit=1');
    expect(hasRateLimitHeaders(r.headers), 'the RateLimit and RateLimit-Policy headers are missing');
    return `RateLimit: ${r.headers.get('ratelimit')}`;
  });

  await check('every response carries an X-Request-Id', async () => {
    const r = await call('GET', '/api/health');
    expect(/^[0-9a-f-]{36}$/.test(r.headers.get('x-request-id') ?? ''), 'X-Request-Id is missing or not an id');
  });

  const times = [];
  await check(`${TIMING_REQUESTS} sequential GET /api/jobs requests all answer 200`, async () => {
    for (let i = 0; i < TIMING_REQUESTS; i += 1) {
      const r = await call('GET', '/api/jobs?limit=5');
      expect(r.status === 200, `request ${i + 1} got HTTP ${r.status}`);
      times.push(r.ms);
    }
  });

  const failed = results.filter((result) => !result.ok).length;
  if (times.length === TIMING_REQUESTS) {
    console.log(
      `\nResponse time, ${TIMING_REQUESTS} sequential requests to GET /api/jobs: median ${median(times).toFixed(0)} ms, maximum ${Math.max(...times).toFixed(0)} ms, minimum ${Math.min(...times).toFixed(0)} ms.` +
        '\nThis measures one machine\'s network path to the server at one moment. It is not the latency other people see.'
    );
  }
  console.log(`\n${results.length - failed} of ${results.length} checks passed${failed ? `, ${failed} FAILED` : ''}.`);
  return failed === 0;
};

// Runs only when started directly (node scripts/smokeTest.js ...), never when imported.
if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const [apiArg, frontendArg] = process.argv.slice(2);
  if (!apiArg || !frontendArg) {
    console.error('Usage: node scripts/smokeTest.js <API_BASE_URL> <FRONTEND_ORIGIN>');
    process.exit(2);
  }
  run(apiArg, frontendArg).then(
    (ok) => process.exit(ok ? 0 : 1),
    (err) => {
      console.error(err.message);
      process.exit(2);
    }
  );
}
