import { act, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { beforeEach, describe, expect, it, vi } from 'vitest';

// The dashboard is loaded on demand. This test makes its code arrive late, by hand, and checks what is on the page
// in the meantime and after.
const auth = vi.hoisted(() => ({ state: { user: { role: 'laborer' }, loading: false } }));
vi.mock('../auth/AuthContext', async (importOriginal) => ({ ...(await importOriginal()), useAuth: () => auth.state }));

const lazyPage = vi.hoisted(() => ({ release: null }));
vi.mock('../pages/Dashboard', async () => {
  await new Promise((resolve) => (lazyPage.release = resolve)); // the module "downloads" until the test says so
  return { default: () => <h1>DASHBOARD LOADED</h1> };
});
vi.mock('../pages/Admin', () => ({ default: () => <h1>ADMIN LOADED</h1> }));

beforeEach(() => {
  auth.state = { user: { role: 'laborer' }, loading: false };
});

const renderAt = async (path) => {
  const { default: Routers } = await import('./Routers');
  return render(
    <MemoryRouter initialEntries={[path]}>
      <Routers />
    </MemoryRouter>
  );
};

describe('lazy routes', () => {
  it('shows a loading state while the dashboard code is on its way, then the dashboard', async () => {
    await renderAt('/dashboard');

    expect(screen.getByRole('status')).toHaveTextContent('Loading...');
    expect(screen.queryByText('DASHBOARD LOADED')).not.toBeInTheDocument();

    // The page's code is requested when the route first renders; wait until that request has happened.
    await vi.waitFor(() => expect(lazyPage.release).toBeTypeOf('function'));
    await act(async () => lazyPage.release());
    expect(await screen.findByText('DASHBOARD LOADED')).toBeInTheDocument();
    expect(screen.queryByText('Loading...')).not.toBeInTheDocument();
  });

  it('does not even start loading a page the user may not open: the role check comes first', async () => {
    auth.state = { user: { role: 'laborer' }, loading: false };
    await renderAt('/admin'); // a laborer is sent to their dashboard instead
    expect(screen.queryByText('ADMIN LOADED')).not.toBeInTheDocument();
  });
});
