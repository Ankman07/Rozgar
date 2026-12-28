import { createContext, useCallback, useContext, useEffect, useMemo, useState } from 'react';
import { auth, profiles, setUnauthorizedHandler } from '../services/api';
import { clearToken, getToken, saveToken } from './session';

// Where each role lands after logging in.
export const homeFor = (role) => (role === 'admin' ? '/admin' : '/dashboard');

const AuthContext = createContext(null);

// Holds who is logged in. `user` is { id, email, role, profile (the profile's id) } and `profile` is the
// laborer or contractor document. On startup a saved token is checked with GET /api/auth/me, because
// the token may have expired or the user may have been deleted since.
export const AuthProvider = ({ children }) => {
  const [session, setSession] = useState({ user: null, profile: null, loading: Boolean(getToken()) });

  const clearSession = useCallback(() => {
    clearToken();
    setSession({ user: null, profile: null, loading: false });
  }, []);

  useEffect(() => {
    setUnauthorizedHandler(clearSession); // a 401 on a logged-in request ends the session
    if (!getToken()) return;
    auth
      .me()
      .then(({ user, profile }) => setSession({ user, profile, loading: false }))
      .catch(clearSession);
  }, [clearSession]);

  // Saves the token, then loads who it belongs to. Returns the user so the caller can redirect by role.
  const startSession = useCallback(async (token) => {
    saveToken(token);
    const { user, profile } = await auth.me();
    setSession({ user, profile, loading: false });
    return user;
  }, []);

  // turnstileToken is the proof from the captcha widget. The API checks it with Cloudflare before anything else.
  const login = useCallback(
    async (email, password, turnstileToken) => startSession((await auth.login({ email, password, turnstileToken })).token),
    [startSession]
  );
  const register = useCallback(async (data) => startSession((await auth.register(data)).token), [startSession]);

  // Saves changes to the logged-in user's own profile, then shows them everywhere the profile is used.
  const { user } = session;
  const updateProfile = useCallback(
    async (changes) => {
      const saved = await profiles.update(user.role, user.profile, changes);
      // Ignore the answer if the session ended, or became someone else's, while the request was on its way.
      setSession((current) => (current.user?.id === user.id ? { ...current, profile: { ...current.profile, ...saved } } : current));
    },
    [user]
  );

  // Logging out only discards the token on this device. It stays valid until it expires (1 hour);
  // the API has no revocation yet.
  const logout = clearSession;

  const value = useMemo(
    () => ({ ...session, login, register, updateProfile, logout }),
    [session, login, register, updateProfile, logout]
  );
  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>;
};

export const useAuth = () => useContext(AuthContext);
