import { act, render, screen } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { auth, isServerSlow, SLOW_AFTER_MS } from '../../services/api';
import ServerWakingNotice from './index';

// A fetch whose answer the test releases by hand, so "the server is slow" can be made to happen exactly.
const pendingFetch = () => {
  let answer;
  const fetchFn = vi.fn(() => new Promise((resolve) => (answer = resolve)));
  vi.stubGlobal('fetch', fetchFn);
  return { fetchFn, respond: (status = 200, body = {}) => answer({ status, ok: status < 400, headers: { get: () => null }, json: async () => body }) };
};

beforeEach(() => vi.useFakeTimers());
afterEach(() => vi.useRealTimers());

const noticeText = /The server is waking up\. This can take up to a minute\./;

describe('ServerWakingNotice', () => {
  it('shows nothing while requests are quick', async () => {
    const { respond } = pendingFetch();
    render(<ServerWakingNotice />);
    const call = auth.me();
    await act(async () => vi.advanceTimersByTime(SLOW_AFTER_MS - 1));
    expect(screen.queryByText(noticeText)).not.toBeInTheDocument();

    await act(async () => respond());
    await call;
    expect(screen.queryByText(noticeText)).not.toBeInTheDocument();
    expect(isServerSlow()).toBe(false);
  });

  it('shows the calm message once a request has waited 3 seconds', async () => {
    const { respond } = pendingFetch();
    render(<ServerWakingNotice />);
    const call = auth.me();

    await act(async () => vi.advanceTimersByTime(SLOW_AFTER_MS));
    expect(screen.getByRole('status')).toHaveTextContent(noticeText);

    await act(async () => respond());
    await call;
  });

  it('goes away by itself when the answer arrives, and the request was never repeated', async () => {
    const { fetchFn, respond } = pendingFetch();
    render(<ServerWakingNotice />);
    const call = auth.me();
    await act(async () => vi.advanceTimersByTime(SLOW_AFTER_MS + 30_000)); // a long wait
    expect(screen.getByText(noticeText)).toBeInTheDocument();

    await act(async () => respond());
    await call;
    expect(screen.queryByText(noticeText)).not.toBeInTheDocument();
    expect(fetchFn).toHaveBeenCalledTimes(1); // no retry loop
  });

  it('also goes away when the slow request fails (the server answers 500) or is cancelled', async () => {
    const first = pendingFetch();
    render(<ServerWakingNotice />);
    const failing = auth.me().catch((err) => err);
    await act(async () => vi.advanceTimersByTime(SLOW_AFTER_MS));
    expect(screen.getByText(noticeText)).toBeInTheDocument();
    await act(async () => first.respond(500, { error: 'boom' }));
    expect((await failing).status).toBe(500);
    expect(screen.queryByText(noticeText)).not.toBeInTheDocument();

    // A cancelled request: fetch rejects with an AbortError.
    let rejectFetch;
    vi.stubGlobal('fetch', vi.fn(() => new Promise((_, reject) => (rejectFetch = reject))));
    const cancelled = auth.me().catch((err) => err);
    await act(async () => vi.advanceTimersByTime(SLOW_AFTER_MS));
    expect(screen.getByText(noticeText)).toBeInTheDocument();
    await act(async () => rejectFetch(Object.assign(new Error('aborted'), { name: 'AbortError' })));
    expect((await cancelled).name).toBe('AbortError');
    expect(screen.queryByText(noticeText)).not.toBeInTheDocument();
  });

  it('stays visible while ANY request is slow, and goes only when the last slow one is done', async () => {
    const answers = [];
    vi.stubGlobal('fetch', vi.fn(() => new Promise((resolve) => answers.push(resolve))));
    const ok = { status: 200, ok: true, headers: { get: () => null }, json: async () => ({}) };
    render(<ServerWakingNotice />);
    const a = auth.me();
    const b = auth.me();
    await act(async () => vi.advanceTimersByTime(SLOW_AFTER_MS));
    expect(screen.getByText(noticeText)).toBeInTheDocument();

    await act(async () => answers[0](ok));
    await a;
    expect(screen.getByText(noticeText)).toBeInTheDocument(); // b is still slow

    await act(async () => answers[1](ok));
    await b;
    expect(screen.queryByText(noticeText)).not.toBeInTheDocument();
  });
});
