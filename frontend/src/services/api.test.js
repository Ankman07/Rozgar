import { describe, expect, it, vi } from 'vitest';
import { auth, isServerSlow, jobs, setUnauthorizedHandler, SLOW_AFTER_MS, toQueryString } from './api';

const respond = (status, body, headers = {}) =>
  vi.fn(async () => ({
    status,
    ok: status >= 200 && status < 300,
    headers: { get: (name) => headers[name] ?? null },
    json: async () => body,
  }));

describe('toQueryString', () => {
  it('leaves out empty values and repeats list items', () => {
    expect(toQueryString({ q: 'welder', page: 2, location: '', skill: ['a', 'b'], minPay: undefined, none: null })).toBe(
      '?q=welder&page=2&skill=a&skill=b'
    );
  });

  it('returns an empty string when there is nothing to send', () => {
    expect(toQueryString({})).toBe('');
    expect(toQueryString({ q: '', skill: [] })).toBe('');
  });
});

describe('API errors', () => {
  it('keeps the status, the field details and the code the server sent', async () => {
    vi.stubGlobal('fetch', respond(400, { error: 'Verification failed. Please try again.', code: 'captcha_failed' }));
    await expect(auth.login({ email: 'a@b.c', password: 'x', turnstileToken: 't' })).rejects.toMatchObject({
      status: 400,
      code: 'captcha_failed',
      message: 'Verification failed. Please try again.',
    });
  });

  it('reads retryAfter from the header, and from the body when the header is not readable', async () => {
    vi.stubGlobal('fetch', respond(429, { error: 'Slow down', retryAfter: 30 }, { 'Retry-After': '45' }));
    await expect(auth.login({})).rejects.toMatchObject({ status: 429, retryAfter: 45 });

    vi.stubGlobal('fetch', respond(429, { error: 'Slow down', retryAfter: 30 }));
    await expect(auth.login({})).rejects.toMatchObject({ status: 429, retryAfter: 30 });
  });

  it('tells the app when a request that carried a token gets 401', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    window.localStorage.setItem('rozgar.token', 'some-token');
    vi.stubGlobal('fetch', respond(401, { error: 'Not logged in' }));
    await expect(auth.me()).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).toHaveBeenCalledTimes(1);
    setUnauthorizedHandler(null);
  });

  it('does not call the 401 handler when no token was sent (a wrong password is not an expired session)', async () => {
    const onUnauthorized = vi.fn();
    setUnauthorizedHandler(onUnauthorized);
    vi.stubGlobal('fetch', respond(401, { error: 'Invalid email or password' }));
    await expect(auth.login({})).rejects.toMatchObject({ status: 401 });
    expect(onUnauthorized).not.toHaveBeenCalled();
    setUnauthorizedHandler(null);
  });
});

describe('network failures', () => {
  it('replaces the browser message with one a person can act on', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new TypeError('Failed to fetch'); }));
    await expect(auth.login({})).rejects.toMatchObject({
      code: 'network',
      message: 'Could not reach the server. Check your connection and try again.',
    });
  });

  it('leaves a cancelled request as an AbortError, which callers ignore', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => { throw new DOMException('aborted', 'AbortError'); }));
    await expect(jobs.search({})).rejects.toMatchObject({ name: 'AbortError' });
  });

  it('clears the "server is waking up" state when a slow request fails', async () => {
    vi.useFakeTimers();
    try {
      let fail;
      vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve, reject) => { fail = reject; })));
      const outcome = expect(auth.login({})).rejects.toMatchObject({ code: 'network' });
      await vi.advanceTimersByTimeAsync(SLOW_AFTER_MS);
      expect(isServerSlow()).toBe(true);
      fail(new TypeError('Failed to fetch'));
      await outcome;
      expect(isServerSlow()).toBe(false);
    } finally {
      vi.useRealTimers();
    }
  });
});
