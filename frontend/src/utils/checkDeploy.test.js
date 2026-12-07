import { readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkVercelJson, PLACEHOLDER } from '../../scripts/checkDeploy.js';

// Vitest runs in the frontend folder, so vercel.json is found from the working directory.
const VERCEL_JSON = path.resolve(process.cwd(), 'vercel.json');

describe('check:deploy', () => {
  it('fails while the API origin placeholder is still in vercel.json', () => {
    const problems = checkVercelJson(`{ "headers": [{ "value": "connect-src 'self' ${PLACEHOLDER}" }] }`);
    expect(problems.join(' ')).toContain(PLACEHOLDER);
  });

  it('passes when the placeholder has been replaced', () => {
    expect(checkVercelJson('{ "headers": [{ "value": "connect-src \'self\' https://api.example" }] }')).toEqual([]);
  });

  it('also fails on text that is not JSON', () => {
    expect(checkVercelJson('{ not json').join(' ')).toMatch(/not valid JSON/);
  });

  it('the real vercel.json in this repository passes the check', () => {
    expect(checkVercelJson(readFileSync(VERCEL_JSON, 'utf8'))).toEqual([]);
  });
});

describe('vercel.json', () => {
  const config = JSON.parse(readFileSync(VERCEL_JSON, 'utf8'));
  const headerValue = (key) => config.headers.flatMap((entry) => entry.headers).find((header) => header.key === key)?.value;

  // Vercel matches `source` with its own path-to-regexp rules. A RegExp is a close stand-in for this simple
  // pattern, but only a real deployment proves it (see the checklist in docs/deployment.md).
  const rewritten = (pathname) => config.rewrites.some(({ source }) => new RegExp(`^${source}$`).test(pathname));

  it('sends every deep link to index.html, so refreshing /dashboard is not a 404', () => {
    for (const pathname of ['/', '/login', '/signup', '/jobs', '/dashboard', '/notifications', '/does-not-exist']) {
      expect(rewritten(pathname), pathname).toBe(true);
    }
  });

  it('does not answer a missing file with the app, so it can be a real 404', () => {
    for (const pathname of ['/does-not-exist.png', '/favicon.svg', '/assets/gone-123.js']) {
      expect(rewritten(pathname), pathname).toBe(false);
    }
  });

  it('turns off browser features the app never uses', () => {
    expect(headerValue('Permissions-Policy')).toBe('camera=(), microphone=(), geolocation=()');
  });

  it('sets the security headers', () => {
    expect(headerValue('X-Content-Type-Options')).toBe('nosniff');
    expect(headerValue('Referrer-Policy')).toBe('strict-origin-when-cross-origin');
    expect(headerValue('X-Frame-Options')).toBe('DENY');
  });

  it('ships the CSP in report-only mode first, and allows Cloudflare and the API origin', () => {
    expect(headerValue('Content-Security-Policy')).toBeUndefined(); // not enforcing yet
    const policy = headerValue('Content-Security-Policy-Report-Only');
    expect(policy).toContain("default-src 'self'");
    expect(policy).toMatch(/script-src [^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(policy).toMatch(/frame-src [^;]*https:\/\/challenges\.cloudflare\.com/);
    expect(policy).toMatch(/connect-src 'self' https:\/\/rozgar-api\.onrender\.com;/); // origin only: no path, no slash
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toMatch(/script-src [^;]*unsafe-inline/); // scripts never get unsafe-inline
  });

  it('refuses to deploy a leftover placeholder, then builds with the production command', () => {
    expect(config.buildCommand).toBe('npm run check:deploy && npm run build:prod');
  });
});
