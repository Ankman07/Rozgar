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

  it('the real vercel.json in this repository is valid JSON, and until Part B it still has the placeholder', () => {
    const text = readFileSync(VERCEL_JSON, 'utf8');
    expect(() => JSON.parse(text)).not.toThrow();
    expect(text).toContain(PLACEHOLDER); // when this fails, the placeholder was replaced: delete this assertion then
  });
});

describe('vercel.json', () => {
  const config = JSON.parse(readFileSync(VERCEL_JSON, 'utf8'));
  const headerValue = (key) => config.headers.flatMap((entry) => entry.headers).find((header) => header.key === key)?.value;

  it('sends every deep link to index.html, so refreshing /dashboard is not a 404', () => {
    expect(config.rewrites).toContainEqual({ source: '/(.*)', destination: '/index.html' });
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
    expect(policy).toMatch(/connect-src [^;]*__API_ORIGIN__/);
    expect(policy).toContain("frame-ancestors 'none'");
    expect(policy).not.toMatch(/script-src [^;]*unsafe-inline/); // scripts never get unsafe-inline
  });

  it('builds with the production command that checks the environment', () => {
    expect(config.buildCommand).toBe('npm run build:prod');
  });
});
