import { fireEvent, render, screen, within } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import { loadDistricts } from '../../utils/hooks/useDistricts';
import Dashboard from './index';

const session = vi.hoisted(() => ({ user: {}, profile: null }));
vi.mock('../../auth/AuthContext', () => ({ useAuth: () => session }));
vi.mock('./JobPostings', () => ({ default: () => <h1>Publish a listing</h1> }));
vi.mock('./BrowseJobs', () => ({ default: () => <h1>Browse listings</h1> }));

it.each([
  ['contractor', { companyName: 'Fixture Works', operationalLocation: 'Pune' }, 'Post a job', 'Publish a listing'],
  ['laborer', { name: 'Fixture Worker', currentLocation: 'Pune' }, 'Find work', 'Browse listings'],
])('shows real %s profile data and a direct path to jobs', (role, profile, action, destination) => {
  session.user = { role, email: 'me@example.test' };
  session.profile = profile;
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  const record = screen.getByRole('region', { name: 'Account details' });
  expect(record).toHaveTextContent('me@example.test');
  expect(record).toHaveTextContent('Pune');
  expect(record).toHaveTextContent(profile.name ?? profile.companyName);
  expect(screen.queryByDisplayValue('John Doe')).not.toBeInTheDocument();
  expect(screen.queryByText('Status: Verified')).not.toBeInTheDocument();
  expect(screen.queryByRole('button', { name: 'Update Profile' })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: action, exact: true }));
  expect(screen.getByRole('heading', { name: destination })).toBeInTheDocument();
});

it('shows the district in words, and asks for one only when the profile has none', async () => {
  await loadDistricts();
  session.user = { role: 'laborer', email: 'me@example.test' };
  session.profile = { name: 'Fixture Worker', districtCode: 490, currentLocation: 'Hinjewadi' };
  const { unmount } = render(<MemoryRouter><Dashboard /></MemoryRouter>);
  expect(screen.getByRole('region', { name: 'Account details' })).toHaveTextContent('Hinjewadi, Pune, Maharashtra');
  expect(screen.queryByRole('heading', { name: 'Add your district' })).not.toBeInTheDocument();
  unmount();

  session.profile = { name: 'Fixture Worker', currentLocation: 'Pune' };
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  expect(screen.getByRole('heading', { name: 'Add your district' })).toBeInTheDocument();
});

it('labels sample data and responds without claiming it enrolled a worker', () => {
  session.user = { role: 'laborer', email: 'me@example.test' };
  session.profile = null;
  render(<MemoryRouter><Dashboard /></MemoryRouter>);
  const nav = screen.getByRole('navigation', { name: 'Workspace sections' });
  fireEvent.click(within(nav).getByRole('button', { name: 'Training' }));
  expect(screen.getByText('Sample workspace')).toBeInTheDocument();
  fireEvent.click(screen.getAllByRole('button', { name: 'Enroll' })[0]);
  expect(screen.getByRole('status')).toHaveTextContent(/preview only.*nothing was saved or sent/i);
});

it('starts the next section at the top when a long workspace page has scrolled', () => {
  session.user = { role: 'contractor', email: 'me@example.test' };
  session.profile = null;
  const scroll = vi.spyOn(window, 'scrollTo').mockImplementation(() => {});
  vi.stubGlobal('scrollY', 385);
  try {
    render(<MemoryRouter><Dashboard /></MemoryRouter>);
    expect(scroll).not.toHaveBeenCalled();
    const nav = screen.getByRole('navigation', { name: 'Workspace sections' });
    fireEvent.click(within(nav).getByRole('button', { name: 'Job Posting' }));
    expect(screen.getByRole('heading', { name: 'Publish a listing' })).toBeVisible();
    expect(scroll).toHaveBeenCalledWith(0, 0);
  } finally {
    scroll.mockRestore();
    vi.unstubAllGlobals();
  }
});
