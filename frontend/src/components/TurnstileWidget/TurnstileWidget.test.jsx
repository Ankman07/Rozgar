import { act, render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode, createRef } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

// A stand-in for Cloudflare's script: it records every call, so a test can say how many widgets exist.
// This is NOT the real widget: it proves our component's lifecycle, not Cloudflare's behaviour.
const installFakeTurnstile = () => {
  const fake = {
    nextId: 0,
    renders: [], // { id, options }
    active: new Set(), // ids that were rendered and not removed
    resets: [],
    removes: [],
    render(container, options) {
      fake.nextId += 1;
      const id = `widget-${fake.nextId}`;
      fake.renders.push({ id, options, container });
      fake.active.add(id);
      return id;
    },
    reset(id) {
      fake.resets.push(id);
    },
    remove(id) {
      fake.removes.push(id);
      fake.active.delete(id);
    },
  };
  window.turnstile = fake;
  return fake;
};

// SITE_KEY is read when the component file is first loaded, so the environment is set first and the file is
// loaded fresh for each test.
const loadWidget = async (siteKey = 'test-site-key') => {
  vi.stubEnv('VITE_TURNSTILE_SITE_KEY', siteKey);
  vi.resetModules();
  const { default: TurnstileWidget } = await import('./index');
  return TurnstileWidget;
};

beforeEach(() => {
  delete window.turnstile;
  document.getElementById('cloudflare-turnstile-script')?.remove();
});
afterEach(() => {
  delete window.turnstile;
  vi.unstubAllEnvs();
});

describe('TurnstileWidget', () => {
  it('renders exactly one widget under React.StrictMode, which mounts everything twice in development', async () => {
    const fake = installFakeTurnstile();
    const TurnstileWidget = await loadWidget();

    render(
      <StrictMode>
        <TurnstileWidget action="login" onToken={vi.fn()} onExpire={vi.fn()} />
      </StrictMode>
    );

    await waitFor(() => expect(fake.renders.length).toBeGreaterThan(0));
    expect(fake.renders).toHaveLength(1);
    expect(fake.active.size).toBe(1);
  });

  it('removes its widget when it is unmounted: none is left active', async () => {
    const fake = installFakeTurnstile();
    const TurnstileWidget = await loadWidget();
    const { unmount } = render(
      <StrictMode>
        <TurnstileWidget action="login" onToken={vi.fn()} onExpire={vi.fn()} />
      </StrictMode>
    );
    await waitFor(() => expect(fake.active.size).toBe(1));

    unmount();
    expect(fake.active.size).toBe(0);
    expect(fake.removes).toEqual(fake.renders.map((entry) => entry.id));
  });

  it('renders with the site key, the action, the light theme, language auto and a size', async () => {
    const fake = installFakeTurnstile();
    const TurnstileWidget = await loadWidget('my-test-key');
    render(<TurnstileWidget action="register" onToken={vi.fn()} onExpire={vi.fn()} />);

    await waitFor(() => expect(fake.renders).toHaveLength(1));
    expect(fake.renders[0].options).toMatchObject({ sitekey: 'my-test-key', action: 'register', theme: 'light', language: 'auto' });
    expect(['flexible', 'compact']).toContain(fake.renders[0].options.size);
  });

  it('passes the token to onToken, and tells the form when the token expires', async () => {
    const fake = installFakeTurnstile();
    const TurnstileWidget = await loadWidget();
    const onToken = vi.fn();
    const onExpire = vi.fn();
    render(<TurnstileWidget action="login" onToken={onToken} onExpire={onExpire} />);
    await waitFor(() => expect(fake.renders).toHaveLength(1));
    const { options } = fake.renders[0];

    act(() => options.callback('token-123'));
    expect(onToken).toHaveBeenCalledWith('token-123');

    act(() => options['expired-callback']());
    expect(onExpire).toHaveBeenCalledTimes(1);
  });

  it('uses the latest callbacks without rebuilding the widget when the parent re-renders', async () => {
    const fake = installFakeTurnstile();
    const TurnstileWidget = await loadWidget();
    const first = vi.fn();
    const second = vi.fn();
    const { rerender } = render(<TurnstileWidget action="login" onToken={first} onExpire={vi.fn()} />);
    await waitFor(() => expect(fake.renders).toHaveLength(1));

    rerender(<TurnstileWidget action="login" onToken={second} onExpire={vi.fn()} />);
    act(() => fake.renders[0].options.callback('t'));

    expect(first).not.toHaveBeenCalled();
    expect(second).toHaveBeenCalledWith('t');
    expect(fake.renders).toHaveLength(1); // not rebuilt
  });

  it('exposes reset() to the parent form, which asks Cloudflare for a new token', async () => {
    const fake = installFakeTurnstile();
    const TurnstileWidget = await loadWidget();
    const ref = createRef();
    render(<TurnstileWidget ref={ref} action="login" onToken={vi.fn()} onExpire={vi.fn()} />);
    await waitFor(() => expect(fake.renders).toHaveLength(1));

    ref.current.reset();
    expect(fake.resets).toEqual([fake.renders[0].id]);
  });

  it('reset() before the widget exists does nothing and does not throw', async () => {
    const TurnstileWidget = await loadWidget();
    const ref = createRef();
    render(<TurnstileWidget ref={ref} action="login" onToken={vi.fn()} onExpire={vi.fn()} />); // the script has not loaded
    expect(() => ref.current.reset()).not.toThrow();
  });

  it('a widget error clears the token and shows a message with a Try again button', async () => {
    const fake = installFakeTurnstile();
    const TurnstileWidget = await loadWidget();
    const onExpire = vi.fn();
    render(<TurnstileWidget action="login" onToken={vi.fn()} onExpire={onExpire} />);
    await waitFor(() => expect(fake.renders).toHaveLength(1));

    act(() => fake.renders[0].options['error-callback']('300030'));

    expect(onExpire).toHaveBeenCalled();
    expect(screen.getByRole('alert')).toHaveTextContent(/could not be loaded/i);
    expect(screen.getByRole('button', { name: 'Try again' })).toBeInTheDocument();
  });

  it('Try again after an error builds a fresh widget', async () => {
    const fake = installFakeTurnstile();
    const TurnstileWidget = await loadWidget();
    render(<TurnstileWidget action="login" onToken={vi.fn()} onExpire={vi.fn()} />);
    await waitFor(() => expect(fake.renders).toHaveLength(1));
    act(() => fake.renders[0].options['error-callback']());

    await userEvent.click(screen.getByRole('button', { name: 'Try again' }));

    await waitFor(() => expect(fake.renders).toHaveLength(2));
    expect(fake.active.size).toBe(1); // the old one was removed, one is live
  });

  it('with no site key it says so, renders nothing and offers no Try again (it cannot help)', async () => {
    const fake = installFakeTurnstile();
    const TurnstileWidget = await loadWidget('');
    render(<TurnstileWidget action="login" onToken={vi.fn()} onExpire={vi.fn()} />);

    expect(screen.getByRole('alert')).toHaveTextContent(/site key is missing/i);
    expect(screen.queryByRole('button', { name: 'Try again' })).not.toBeInTheDocument();
    expect(fake.renders).toHaveLength(0);
  });

  describe('when the script cannot be loaded', () => {
    const scripts = () => document.querySelectorAll('script[src*="challenges.cloudflare.com/turnstile"]');

    it('shows a message and Try again, and keeps no failed script tag around', async () => {
      const TurnstileWidget = await loadWidget();
      render(<TurnstileWidget action="login" onToken={vi.fn()} onExpire={vi.fn()} />);
      await waitFor(() => expect(scripts()).toHaveLength(1));

      act(() => scripts()[0].onerror());

      expect(await screen.findByRole('alert')).toHaveTextContent(/could not be loaded/i);
      expect(scripts()).toHaveLength(0);
    });

    it('Try again loads the script once more, and the widget appears when it works', async () => {
      const TurnstileWidget = await loadWidget();
      render(<TurnstileWidget action="login" onToken={vi.fn()} onExpire={vi.fn()} />);
      await waitFor(() => expect(scripts()).toHaveLength(1));
      act(() => scripts()[0].onerror());
      await screen.findByRole('button', { name: 'Try again' });

      await userEvent.click(screen.getByRole('button', { name: 'Try again' }));
      await waitFor(() => expect(scripts()).toHaveLength(1)); // a new request for the script

      const fake = installFakeTurnstile(); // this time it "works"
      act(() => scripts()[0].onload());
      await waitFor(() => expect(fake.renders).toHaveLength(1));
      expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('two widgets on one page share one script request', async () => {
      const TurnstileWidget = await loadWidget();
      render(
        <>
          <TurnstileWidget action="login" onToken={vi.fn()} onExpire={vi.fn()} />
          <TurnstileWidget action="register" onToken={vi.fn()} onExpire={vi.fn()} />
        </>
      );
      await waitFor(() => expect(scripts()).toHaveLength(1));
    });
  });
});
