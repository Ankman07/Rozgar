import { act, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { AuthProvider, useAuth } from './AuthContext';

// The API module is replaced at its boundary: no network, and each test says what the server answers.
const api = vi.hoisted(() => ({
  me: vi.fn(),
  login: vi.fn(),
  register: vi.fn(),
  updateProfile: vi.fn(),
  setUnauthorizedHandler: vi.fn(),
}));
vi.mock('../services/api', () => ({
  auth: { me: api.me, login: api.login, register: api.register },
  profiles: { update: api.updateProfile },
  setUnauthorizedHandler: api.setUnauthorizedHandler,
}));

const TOKEN_KEY = 'rozgar.token';
const laborer = { id: 'u1', email: 'ravi@example.com', role: 'laborer', profile: 'p1' };

let current; // the value AuthContext gives to a component, captured for the test to read and call
const Probe = () => {
  current = useAuth();
  return <p>{current.loading ? 'loading' : current.user ? `logged in as ${current.user.email}` : 'logged out'}</p>;
};
const renderProvider = () =>
  render(
    <AuthProvider>
      <Probe />
    </AuthProvider>
  );

beforeEach(() => {
  api.me.mockReset();
  api.login.mockReset();
  api.register.mockReset();
  api.updateProfile.mockReset();
  api.setUnauthorizedHandler.mockReset();
});

describe('AuthContext', () => {
  it('with no saved token: logged out at once, and the server is not asked', () => {
    renderProvider();
    expect(screen.getByText('logged out')).toBeInTheDocument();
    expect(api.me).not.toHaveBeenCalled();
  });

  it('restores a saved token by asking GET /api/auth/me, showing "loading" until the answer comes', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'saved-token');
    let answer;
    api.me.mockReturnValue(new Promise((resolve) => (answer = resolve)));

    renderProvider();
    expect(screen.getByText('loading')).toBeInTheDocument();
    expect(api.me).toHaveBeenCalledTimes(1);

    await act(async () => answer({ user: laborer, profile: { name: 'Ravi' } }));
    expect(screen.getByText('logged in as ravi@example.com')).toBeInTheDocument();
    expect(current.profile).toEqual({ name: 'Ravi' });
  });

  it('clears the session, and the saved token, when the server says the token is no good (401)', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'expired-token');
    api.me.mockRejectedValue(Object.assign(new Error('Authentication required'), { status: 401 }));

    renderProvider();
    await waitFor(() => expect(screen.getByText('logged out')).toBeInTheDocument());
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('ends the session when any later request gets a 401: it registers a handler with the API layer', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'good-token');
    api.me.mockResolvedValue({ user: laborer, profile: {} });
    renderProvider();
    await screen.findByText('logged in as ravi@example.com');

    const onUnauthorized = api.setUnauthorizedHandler.mock.calls[0][0];
    act(() => onUnauthorized());

    expect(screen.getByText('logged out')).toBeInTheDocument();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  it('survives localStorage throwing when it reads the token: it behaves as if nobody is logged in', () => {
    vi.spyOn(Storage.prototype, 'getItem').mockImplementation(() => {
      throw new Error('storage is blocked');
    });
    expect(() => renderProvider()).not.toThrow();
    expect(screen.getByText('logged out')).toBeInTheDocument();
    expect(api.me).not.toHaveBeenCalled();
  });

  it('survives localStorage throwing when it saves or clears: login still works for this page view', async () => {
    vi.spyOn(Storage.prototype, 'setItem').mockImplementation(() => {
      throw new Error('storage is full');
    });
    vi.spyOn(Storage.prototype, 'removeItem').mockImplementation(() => {
      throw new Error('storage is blocked');
    });
    api.login.mockResolvedValue({ token: 'new-token', user: laborer });
    api.me.mockResolvedValue({ user: laborer, profile: {} });
    renderProvider();

    await act(async () => {
      await current.login('ravi@example.com', 'correct horse', 'captcha-token');
    });
    expect(screen.getByText('logged in as ravi@example.com')).toBeInTheDocument();

    expect(() => act(() => current.logout())).not.toThrow(); // clearing storage fails too, and nothing breaks
    expect(screen.getByText('logged out')).toBeInTheDocument();
  });

  it('login sends the email, the password and the captcha token, saves the token, and returns the user', async () => {
    api.login.mockResolvedValue({ token: 'new-token', user: laborer });
    api.me.mockResolvedValue({ user: laborer, profile: {} });
    renderProvider();

    let returned;
    await act(async () => {
      returned = await current.login('ravi@example.com', 'correct horse', 'captcha-token');
    });

    expect(api.login).toHaveBeenCalledWith({ email: 'ravi@example.com', password: 'correct horse', turnstileToken: 'captcha-token' });
    expect(window.localStorage.getItem(TOKEN_KEY)).toBe('new-token');
    expect(returned).toEqual(laborer);
  });

  it('a failed login leaves the user logged out and stores nothing', async () => {
    api.login.mockRejectedValue(Object.assign(new Error('Invalid email or password'), { status: 401 }));
    renderProvider();
    await act(async () => {
      await expect(current.login('a@b.co', 'wrong', 't')).rejects.toThrow('Invalid email or password');
    });
    expect(screen.getByText('logged out')).toBeInTheDocument();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });

  describe('updateProfile', () => {
    const logIn = async () => {
      window.localStorage.setItem(TOKEN_KEY, 'good-token');
      api.me.mockResolvedValue({ user: laborer, profile: { name: 'Ravi', skills: 'masonry' } });
      renderProvider();
      await screen.findByText('logged in as ravi@example.com');
    };

    it('saves the change to the user’s own profile and shows it, keeping the other fields', async () => {
      await logIn();
      api.updateProfile.mockResolvedValue({ districtCode: 490 });
      await act(() => current.updateProfile({ districtCode: 490 }));
      expect(api.updateProfile).toHaveBeenCalledWith('laborer', 'p1', { districtCode: 490 });
      expect(current.profile).toEqual({ name: 'Ravi', skills: 'masonry', districtCode: 490 });
    });

    it('a failed save changes nothing, and the caller gets the error', async () => {
      await logIn();
      api.updateProfile.mockRejectedValue(new Error('Please try again'));
      await act(() => expect(current.updateProfile({ districtCode: 490 })).rejects.toThrow('Please try again'));
      expect(current.profile).toEqual({ name: 'Ravi', skills: 'masonry' });
    });

    it('an answer that comes after logging out does not bring the profile back', async () => {
      await logIn();
      let answer;
      api.updateProfile.mockReturnValue(new Promise((resolve) => (answer = resolve)));
      const saving = current.updateProfile({ districtCode: 490 });
      act(() => current.logout());
      await act(async () => {
        answer({ name: 'Ravi', districtCode: 490 });
        await saving;
      });
      expect(current.profile).toBeNull();
    });
  });

  it('logout discards the token and the session', async () => {
    window.localStorage.setItem(TOKEN_KEY, 'good-token');
    api.me.mockResolvedValue({ user: laborer, profile: {} });
    renderProvider();
    await screen.findByText('logged in as ravi@example.com');

    act(() => current.logout());
    expect(screen.getByText('logged out')).toBeInTheDocument();
    expect(window.localStorage.getItem(TOKEN_KEY)).toBeNull();
  });
});
