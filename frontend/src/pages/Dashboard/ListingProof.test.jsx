import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { beforeAll, beforeEach, expect, it, vi } from 'vitest';
import { loadDistricts } from '../../utils/hooks/useDistricts';
import JobPostings from './JobPostings';

const api = vi.hoisted(() => ({ list: vi.fn(), create: vi.fn() }));
const auth = vi.hoisted(() => ({ profile: null }));
vi.mock('../../auth/AuthContext', () => ({
  useAuth: () => ({ user: { profile: 'test-company' }, profile: auth.profile }),
}));
vi.mock('../../services/api', () => ({ contractorJobs: api.list, jobs: { create: api.create } }));

beforeAll(loadDistricts);
beforeEach(() => {
  auth.profile = { companyName: 'Fixture Foundry' };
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
  expect(proof.getByText('Not specified')).toBeInTheDocument();
  set('State:', '27');
  set('District:', '484');
  expect(proof.getByText('Nagpur, Maharashtra')).toBeInTheDocument();
  set('Area or landmark (optional):', 'Hingna');
  set('Required Skills (comma-separated):', 'presswork, welding');
  for (const text of ['Fixture Foundry', 'Workshop fitter', 'Maintain the workshop presses.', 'Hingna, Nagpur, Maharashtra', 'presswork', 'welding']) {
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
  set('State:', '27'); set('District:', '484');
  set('Job Title:', 'Electrical fitter'); set('Job Description:', 'Wire the test fixture.');
  set('Required Skills (comma-separated):', 'wiring, testing'); set('Minimum Pay:', '700'); set('Maximum Pay:', '900');
  expect(api.create).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: 'Post Job' }));
  await waitFor(() => expect(api.create).toHaveBeenCalledTimes(1));
  expect(api.create).toHaveBeenCalledWith({ title: 'Electrical fitter', description: 'Wire the test fixture.', districtCode: 484, location: '',
    skills: ['wiring', 'testing'], pay: { min: 700, max: 900, period: 'day' } });
  expect(await proof.findByText('Add a job title')).toBeInTheDocument();
});

it('starts every new listing with the contractor’s own district, which can be changed', async () => {
  auth.profile = { companyName: 'Fixture Foundry', districtCode: 490 };
  const proof = await setup();
  expect(screen.getByLabelText('State:')).toHaveDisplayValue('Maharashtra');
  expect(screen.getByLabelText('District:')).toHaveDisplayValue('Pune');
  expect(proof.getByText('Pune, Maharashtra')).toBeInTheDocument();

  set('District:', '494');
  set('Job Title:', 'Mason'); set('Job Description:', 'Brick work.');
  fireEvent.click(screen.getByRole('button', { name: 'Post Job' }));
  await screen.findByText('Job posted');
  expect(api.create.mock.calls[0][0].districtCode).toBe(494);
  expect(screen.getByLabelText('District:')).toHaveDisplayValue('Pune'); // the next listing starts from home again
});

it('never sends a listing without a district, even when the browser does not check the form', async () => {
  await setup();
  set('Job Title:', 'Mason'); set('Job Description:', 'Brick work.');
  expect(screen.getByLabelText('District:')).toBeRequired();
  fireEvent.submit(screen.getByRole('button', { name: 'Post Job' }).form); // skips the browser's own check
  expect(await screen.findByRole('alert')).toHaveTextContent('Choose the district where the work is');
  expect(screen.getByLabelText('District:')).toHaveAttribute('aria-invalid', 'true');
  expect(api.create).not.toHaveBeenCalled();
});
