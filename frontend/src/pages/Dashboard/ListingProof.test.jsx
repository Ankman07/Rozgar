import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vitest';
import JobPostings from './JobPostings';

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ user: { profile: 'test-company' }, profile: { companyName: 'Fixture Foundry' } }),
}));
vi.mock('../../services/api', () => ({ contractorJobs: api.list, jobs: { create: api.create } }));

beforeEach(() => {
  api.list.mockReset().mockResolvedValue({ data: [], page: 1, total: 0, totalPages: 0 });
  api.create.mockReset().mockResolvedValue({});
});

async function setup() {
  render(<JobPostings />);
  await screen.findByText(/no jobs posted/i);
  const disclosure = screen.getByText('Listing preview').closest('details');
  if (!disclosure.open) fireEvent.click(disclosure.querySelector('summary'));
  await waitFor(() => expect(disclosure.open).toBe(true));
  return within(disclosure);
}

const set = (label, value) => fireEvent.change(screen.getByLabelText(label), { target: { value } });

it('typesets the actual draft without publishing, saving, or fabricating a listing', async () => {
  const proof = await setup();
  expect(proof.getByText('Not published')).toBeInTheDocument();
  expect(proof.getByText('Add a job title')).toBeInTheDocument();
  set('Job Title:', 'Workshop fitter');
  set('Job Description:', 'Maintain the workshop presses.');
  set('Location:', 'Nagpur');
  set('Required Skills (comma-separated):', 'presswork, welding');
  for (const text of ['Fixture Foundry', 'Workshop fitter', 'Maintain the workshop presses.', 'Nagpur', 'presswork', 'welding']) {
    expect(proof.getByText(text)).toBeInTheDocument();
  }
  expect(api.create).not.toHaveBeenCalled();
  expect(api.list).toHaveBeenCalledTimes(1);
});

it('does not invent missing or inconsistent pay and uses the same formatting as real job results', async () => {
  const proof = await setup();
  expect(proof.getByText('Not listed')).toBeInTheDocument();
  set('Minimum Pay:', '500');
  expect(proof.getByText('Add a maximum')).toBeInTheDocument();
  set('Maximum Pay:', '100');
  expect(proof.getByText('Check the range')).toBeInTheDocument();
  set('Maximum Pay:', '850');
  expect(proof.getByText('500-850 per day')).toBeInTheDocument();
  set('Maximum Pay:', '500');
  set('Pay Period:', 'month');
  expect(proof.getByText('500 per month')).toBeInTheDocument();
});

it('sends the original API payload only on Post Job and clears the proof after success', async () => {
  const proof = await setup();
  set('Job Title:', 'Electrical fitter'); set('Job Description:', 'Wire the test fixture.');
  set('Required Skills (comma-separated):', 'wiring, testing'); set('Minimum Pay:', '700'); set('Maximum Pay:', '900');
  expect(api.create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Post Job' }));
  await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
  expect(api.create).toHaveBeenCalledWith({ title: 'Electrical fitter', description: 'Wire the test fixture.', location: '',
    skills: ['wiring', 'testing'], pay: { min: 700, max: 900, period: 'day' } });
  expect(await proof.findByText('Add a job title')).toBeInTheDocument();
});
