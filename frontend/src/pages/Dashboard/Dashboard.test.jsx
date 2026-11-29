import { render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { describe, expect, it, vi } from 'vitest';
import Dashboard from './index';

const auth = vi.hoisted(() => ({ user: null }));
vi.mock('../../auth/AuthContext', async (importActual) => ({
  ...(await importActual()),
  useAuth: () => auth,
}));
// Network calls in the live sections belong to their own suites. This checks which
// role-specific section the entry link opens, not whether a real job can be created.
vi.mock('./JobPostings', () => ({ default: () => <h1>Posting form</h1> }));
vi.mock('./BrowseJobs', () => ({ default: () => <h1>Browse listings</h1> }));

describe('Dashboard entry links', () => {
  it.each([
    ['contractor', '/dashboard?section=jobs', 'Posting form'],
    ['laborer', '/dashboard?section=browse', 'Browse listings'],
    ['laborer', '/dashboard?section=jobs', 'Laborer Profile'],
    ['contractor', '/dashboard?section=browse', 'Contractor Profile'],
    ['contractor', '/dashboard?section=admin', 'Contractor Profile'],
    ['laborer', '/dashboard', 'Laborer Profile'],
  ])('%s opening %s sees %s', (role, path, title) => {
    auth.user = { role, email: 'test@example.test' };
    render(<MemoryRouter initialEntries={[path]}><Dashboard /></MemoryRouter>);
    expect(screen.getByRole('heading', { level: 1, name: title })).toBeInTheDocument();
  });
});
