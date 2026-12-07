import { render, screen } from '@testing-library/react';
import { MemoryRouter, Route, Routes, useLocation } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import ProtectedRoute from './index';

// ProtectedRoute only reads "who is logged in" from AuthContext, so that is the one thing replaced here.
// homeFor (where each role lands) stays the real function.
const auth = vi.hoisted(() => ({ state: {} }));
vi.mock('../../auth/AuthContext', async (importOriginal) => ({
  ...(await importOriginal()),
  useAuth: () => auth.state,
}));

const renderAt = (path, roles) =>
  render(
    <MemoryRouter initialEntries={[path]}>
      <Routes>
        <Route path="/login" element={<p>LOGIN PAGE</p>} />
        <Route path="/dashboard" element={<p>DASHBOARD</p>} />
        <Route path="/admin" element={<p>ADMIN PAGE</p>} />
        <Route
          path="/secret"
          element={
            <ProtectedRoute roles={roles}>
              <p>SECRET CONTENT</p>
            </ProtectedRoute>
          }
        />
      </Routes>
    </MemoryRouter>
  );

beforeEach(() => {
  auth.state = { user: null, loading: false };
});

describe('ProtectedRoute', () => {
  it('sends an anonymous visitor to the login page and shows nothing of the page', () => {
    renderAt('/secret');
    expect(screen.getByText('LOGIN PAGE')).toBeInTheDocument();
    expect(screen.queryByText('SECRET CONTENT')).not.toBeInTheDocument();
  });

  it('waits while the saved login is being checked: no flash of the login page, no content yet', () => {
    auth.state = { user: null, loading: true };
    renderAt('/secret');
    expect(screen.getByText('Loading...')).toBeInTheDocument();
    expect(screen.queryByText('LOGIN PAGE')).not.toBeInTheDocument();
    expect(screen.queryByText('SECRET CONTENT')).not.toBeInTheDocument();
  });

  it('shows the page to any logged-in user when no role is required', () => {
    auth.state = { user: { role: 'laborer' }, loading: false };
    renderAt('/secret');
    expect(screen.getByText('SECRET CONTENT')).toBeInTheDocument();
  });

  it('shows the page to a user with the right role', () => {
    auth.state = { user: { role: 'contractor' }, loading: false };
    renderAt('/secret', ['contractor']);
    expect(screen.getByText('SECRET CONTENT')).toBeInTheDocument();
  });

  it('blocks the wrong role and sends the user to their own home instead', () => {
    auth.state = { user: { role: 'laborer' }, loading: false };
    renderAt('/secret', ['contractor']);
    expect(screen.queryByText('SECRET CONTENT')).not.toBeInTheDocument();
    expect(screen.getByText('DASHBOARD')).toBeInTheDocument();
  });

  it('sends an admin to the admin page when the route is for another role', () => {
    auth.state = { user: { role: 'admin' }, loading: false };
    renderAt('/secret', ['laborer', 'contractor']);
    expect(screen.queryByText('SECRET CONTENT')).not.toBeInTheDocument();
    expect(screen.getByText('ADMIN PAGE')).toBeInTheDocument();
  });

  it('accepts any of several listed roles', () => {
    auth.state = { user: { role: 'admin' }, loading: false };
    renderAt('/secret', ['contractor', 'admin']);
    expect(screen.getByText('SECRET CONTENT')).toBeInTheDocument();
  });
});

describe('ProtectedRoute return address', () => {
  it('tells the login page which address was asked for, including the query', () => {
    const Seen = () => <p>from {useLocation().state?.from}</p>;
    render(
      <MemoryRouter initialEntries={['/secret?tab=2']}>
        <Routes>
          <Route path="/login" element={<Seen />} />
          <Route path="/secret" element={<ProtectedRoute><p>SECRET CONTENT</p></ProtectedRoute>} />
        </Routes>
      </MemoryRouter>
    );
    expect(screen.getByText('from /secret?tab=2')).toBeInTheDocument();
  });
});
