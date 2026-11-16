import { describe, expect, it } from 'vitest';
import {
  corsAllowsOrigin,
  hasRateLimitHeaders,
  isNotFoundShape,
  isPageEnvelope,
  median,
  missingSecurityHeaders,
  normalizeBaseUrl,
} from '../../../scripts/smokeTest.lib.js';

const headers = (object) => new Headers(object);

describe('normalizeBaseUrl', () => {
  it('accepts https, and drops a trailing slash and any path', () => {
    expect(normalizeBaseUrl('https://api.example.com/', 'API')).toBe('https://api.example.com');
    expect(normalizeBaseUrl('https://api.example.com/some/path?x=1', 'API')).toBe('https://api.example.com');
  });

  it('accepts http only for a server on this machine', () => {
    expect(normalizeBaseUrl('http://localhost:5000', 'API')).toBe('http://localhost:5000');
    expect(normalizeBaseUrl('http://127.0.0.1:5000', 'API')).toBe('http://127.0.0.1:5000');
    expect(normalizeBaseUrl('http://[::1]:5000', 'API')).toBe('http://[::1]:5000');
  });

  it.each(['http://api.example.com', 'http://localhost.evil.com', 'ftp://localhost', 'not a url', ''])('refuses %j', (value) => {
    expect(() => normalizeBaseUrl(value, 'API_BASE_URL')).toThrow(/API_BASE_URL/);
  });
});

describe('median', () => {
  it('handles odd, even, unsorted and empty lists', () => {
    expect(median([3, 1, 2])).toBe(2);
    expect(median([1, 2, 3, 4])).toBe(2.5);
    expect(median([])).toBeNull();
  });
});

describe('corsAllowsOrigin', () => {
  it('is true only when the allow header is that origin (or *)', () => {
    expect(corsAllowsOrigin(headers({ 'access-control-allow-origin': 'https://app.example' }), 'https://app.example')).toBe(true);
    expect(corsAllowsOrigin(headers({ 'access-control-allow-origin': '*' }), 'https://app.example')).toBe(true);
    expect(corsAllowsOrigin(headers({ 'access-control-allow-origin': 'https://other.example' }), 'https://app.example')).toBe(false);
    expect(corsAllowsOrigin(headers({}), 'https://app.example')).toBe(false);
  });
});

describe('missingSecurityHeaders', () => {
  const good = { 'x-content-type-options': 'nosniff', 'strict-transport-security': 'max-age=15552000', 'content-security-policy': "default-src 'self'", 'referrer-policy': 'no-referrer' };
  it('reports nothing for a good set', () => {
    expect(missingSecurityHeaders(headers(good))).toEqual([]);
  });
  it('names each missing header, and an X-Powered-By that should not be there', () => {
    expect(missingSecurityHeaders(headers({}))).toHaveLength(4);
    expect(missingSecurityHeaders(headers({ ...good, 'x-powered-by': 'Express' }))).toEqual(['(X-Powered-By should be absent)']);
    expect(missingSecurityHeaders(headers({ ...good, 'x-content-type-options': 'wrong' }))).toEqual(['X-Content-Type-Options: nosniff']);
  });
});

describe('response shapes', () => {
  it('hasRateLimitHeaders needs both headers', () => {
    expect(hasRateLimitHeaders(headers({ ratelimit: '"api"; r=1; t=60', 'ratelimit-policy': '"api"; q=300; w=60' }))).toBe(true);
    expect(hasRateLimitHeaders(headers({ ratelimit: 'x' }))).toBe(false);
  });
  it('isPageEnvelope needs the list and four whole numbers', () => {
    expect(isPageEnvelope({ data: [], page: 1, limit: 20, total: 0, totalPages: 0 })).toBe(true);
    expect(isPageEnvelope({ data: [], page: 1, limit: 20, total: 0 })).toBe(false);
    expect(isPageEnvelope({ data: {}, page: 1, limit: 20, total: 0, totalPages: 0 })).toBe(false);
    expect(isPageEnvelope([])).toBe(false);
    expect(isPageEnvelope(null)).toBe(false);
  });
  it('isNotFoundShape wants a JSON error that says "not found"', () => {
    expect(isNotFoundShape({ error: 'Route not found: GET /api/x' })).toBe(true);
    expect(isNotFoundShape({ error: 'Something went wrong' })).toBe(false);
    expect(isNotFoundShape('<html>404</html>')).toBe(false);
  });
});
