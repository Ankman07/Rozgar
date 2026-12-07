import { act, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import Login from './index';

// The captcha widget is replaced by a button that "solves" it: this file tests the form, not Cloudflare.
// (The widget itself is tested in components/TurnstileWidget.)
const widget = vi.hoisted(() => ({ resets: 0 }));
vi.mock('../../components/TurnstileWidget', async () => {
  const React = await import('react');
  return {
    default: React.forwardRef((props, ref) => {
      React.useImperativeHandle(ref, () => ({ reset: () => (widget.resets += 1) }));
      return (
        <button type="button" onClick={() => props.onToken('captcha-token')}>
          solve captcha
        </button>
      );
    }),
  };
});

const auth = vi.hoisted(() => ({ login: vi.fn(), user: null }));
vi.mock('../../auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal()),
  useAuth: () => ({ user: auth.user, login: auth.login }),
}));

const apiError = (message, extra = {}) => Object.assign(new Error(message), extra);

const setup = ({ fakeTimers = false } = {}) => {
  // delay: null makes user-event act at once, without waiting on a timer between keystrokes, which would hang
  // under fake timers.
  const user = userEvent.setup(fakeTimers ? { delay: null } : {});
  render(
    <MemoryRouter initialEntries={['/login']}>
      <Routes>
        <Route path="/login" element={<Login />} />
        <Route path="/dashboard" element={<p>DASHBOARD</p>} />
        <Route path="/admin" element={<p>ADMIN PAGE</p>} />
      </Routes>
    </MemoryRouter>
  );
  return user;
};
const submitButton = () => screen.getByRole('button', { name: /^(Login|Logging in\.\.\.)$/ });
const fillIn = async (user, email = 'ravi@example.com', password = 'correct horse') => {
  await user.type(screen.getByLabelText('Email'), email);
  await user.type(screen.getByLabelText('Password'), password);
};

beforeEach(() => {
  auth.login.mockReset();
  auth.user = null;
  widget.resets = 0;
});

describe('Login', () => {
  it('keeps the submit button disabled until the captcha has produced a token', async () => {
    const user = setup();
    await fillIn(user);
    expect(submitButton()).toBeDisabled();

    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    expect(submitButton()).toBeEnabled();
  });

  it('does not send the form on Enter while there is no token (the button being disabled is not enough)', async () => {
    const user = setup();
    await fillIn(user);
    await user.type(screen.getByLabelText('Password'), '{Enter}');
    expect(auth.login).not.toHaveBeenCalled();
  });

  it('sends the email, the password and the token, then goes to the dashboard', async () => {
    auth.login.mockResolvedValue({ role: 'laborer' });
    const user = setup();
    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    await user.click(submitButton());

    expect(auth.login).toHaveBeenCalledWith('ravi@example.com', 'correct horse', 'captcha-token');
    expect(await screen.findByText('DASHBOARD')).toBeInTheDocument();
  });

  it('shows the server\'s message inline when the login fails, and asks for a new token', async () => {
    auth.login.mockRejectedValue(apiError('Invalid email or password', { status: 401 }));
    const user = setup();
    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent('Invalid email or password');
    expect(widget.resets).toBe(1); // a token works once
    expect(submitButton()).toBeDisabled(); // and a new one is needed before the next try
  });

  it.each([
    ['captcha_required', 400, 'Please complete the verification and try again.'],
    ['captcha_failed', 400, 'Please complete the verification and try again.'],
    ['captcha_unavailable', 503, 'Verification is unavailable right now. Please try again in a moment.'],
  ])('shows the right words for %s, and resets the widget', async (code, status, message) => {
    // The server's own text is deliberately different: the form must go by `code`, not by the message.
    auth.login.mockRejectedValue(apiError('some other server wording', { status, code }));
    const user = setup();
    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    await user.click(submitButton());

    expect(await screen.findByRole('alert')).toHaveTextContent(message);
    expect(screen.queryByText('some other server wording')).not.toBeInTheDocument();
    expect(widget.resets).toBe(1);
  });

  describe('when the rate limit says 429', () => {
    // The clock moves only when the test moves it (advanceTimersByTime), never in real time, so a slow machine
    // cannot change what the countdown says. Testing Library's findBy would wait with real timers, so these tests
    // flush the pending promises with act() and then read the page.
    beforeEach(() => vi.useFakeTimers());
    const flush = () => act(async () => {});

    it('shows a countdown from retryAfter, disables the button, and does not retry by itself', async () => {
      auth.login.mockRejectedValue(apiError('Too many attempts', { status: 429, retryAfter: 30 }));
      const user = setup({ fakeTimers: true });
      await fillIn(user);
      await user.click(screen.getByRole('button', { name: 'solve captcha' }));
      await user.click(submitButton());
      await flush();

      expect(screen.getByRole('alert')).toHaveTextContent('Too many attempts. Try again in 30 seconds.');
      expect(submitButton()).toBeDisabled();

      await act(async () => vi.advanceTimersByTime(10_000));
      expect(screen.getByRole('alert')).toHaveTextContent('Try again in 20 seconds.');
      expect(auth.login).toHaveBeenCalledTimes(1); // no retry loop
    });

    it('lets the user try again when the countdown is over (with a fresh token)', async () => {
      auth.login.mockRejectedValue(apiError('Too many attempts', { status: 429, retryAfter: 5 }));
      const user = setup({ fakeTimers: true });
      await fillIn(user);
      await user.click(screen.getByRole('button', { name: 'solve captcha' }));
      await user.click(submitButton());
      await flush();
      expect(screen.getByText(/Try again in 5 seconds/)).toBeInTheDocument();

      await act(async () => vi.advanceTimersByTime(6_000));
      expect(screen.queryByText(/Try again in/)).not.toBeInTheDocument();

      await user.click(screen.getByRole('button', { name: 'solve captcha' })); // the widget produced a new token
      expect(submitButton()).toBeEnabled();
    });

    it('says "1 second" in the singular', async () => {
      auth.login.mockRejectedValue(apiError('Too many attempts', { status: 429, retryAfter: 1 }));
      const user = setup({ fakeTimers: true });
      await fillIn(user);
      await user.click(screen.getByRole('button', { name: 'solve captcha' }));
      await user.click(submitButton());
      await flush();
      expect(screen.getByRole('alert')).toHaveTextContent('Try again in 1 second.');
    });
  });

  it('a logged-in visitor is sent straight to their home instead of seeing the form', () => {
    auth.user = { role: 'admin' };
    setup();
    expect(screen.getByText('ADMIN PAGE')).toBeInTheDocument();
  });
});

describe('Login return address', () => {
  const renderFrom = (from) => {
    const user = userEvent.setup();
    render(
      <MemoryRouter initialEntries={[{ pathname: '/login', state: { from } }]}>
        <Routes>
          <Route path="/login" element={<Login />} />
          <Route path="/dashboard" element={<p>DASHBOARD</p>} />
          <Route path="/notifications" element={<p>NOTIFICATIONS</p>} />
          <Route path="/admin" element={<p>ADMIN PAGE</p>} />
        </Routes>
      </MemoryRouter>
    );
    return user;
  };
  const logIn = async (from) => {
    auth.login.mockResolvedValue({ role: 'laborer' });
    const user = renderFrom(from);
    await fillIn(user);
    await user.click(screen.getByRole('button', { name: 'solve captcha' }));
    await user.click(submitButton());
  };

  it('goes back to the page that sent the visitor to log in', async () => {
    await logIn('/notifications');
    expect(await screen.findByText('NOTIFICATIONS')).toBeInTheDocument();
  });

  it.each(['https://evil.example/', '//evil.example', '/admin'])('ignores %s for a laborer and goes home', async (from) => {
    await logIn(from);
    expect(await screen.findByText('DASHBOARD')).toBeInTheDocument();
  });

  it('uses the return address too when the user is already logged in by the time the page draws', () => {
    // After login() the context has a user, so the page's own redirect can run before navigate() does.
    auth.user = { role: 'laborer' };
    renderFrom('/notifications');
    expect(screen.getByText('NOTIFICATIONS')).toBeInTheDocument();
  });
});
