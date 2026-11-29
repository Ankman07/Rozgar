import { fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Home from '.';

vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

it('lets a keyboard user move between separate artwork files without changing the main actions', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Home /></MemoryRouter>);
  const work = screen.getByRole('link', { name: 'Find work' });
  const hire = screen.getAllByRole('link', { name: 'Post a job' })[0];
  const carousel = screen.getByRole('region', { name: 'Trades on Rozgar' });
  const next = within(carousel).getByRole('button', { name: 'Next trade' });
  const frame = document.getElementById(next.getAttribute('aria-controls'));
  const first = within(frame).getByRole('img', { name: /plumber/i });
  fireEvent.load(first);

  next.focus();
  for (const id of ['electrical', 'masonry', 'construction', 'plumbing']) {
    await user.keyboard('{Enter}');
    const incoming = frame.querySelector(`img[src$="trade-${id}.svg"]`);
    fireEvent.load(incoming);
    expect(next).toHaveFocus();
    expect(carousel).toHaveAttribute('data-active-trade', id);
    expect(within(frame).getAllByRole('img')).toEqual([incoming]);
  }
  expect(work).toHaveAttribute('href', '/jobs');
  expect(hire).toHaveAttribute('href', '/signup?role=contractor');
  expect(within(carousel).queryByRole('button', { name: /detail|full scene/i })).not.toBeInTheDocument();
});

it('lets a keyboard user switch field guides and reach the correct public action', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Home /></MemoryRouter>);
  const worker = screen.getByRole('button', { name: /for workers/i });
  const contractor = screen.getByRole('button', { name: /for contractors/i });
  const sheet = within(document.getElementById(contractor.getAttribute('aria-controls')));
  expect(sheet.getByRole('link', { name: 'Explore jobs' })).toHaveAttribute('href', '/jobs');
  contractor.focus();
  await user.keyboard('{Enter}');
  expect(contractor).toHaveAttribute('aria-pressed', 'true');
  expect(sheet.getByRole('heading', { name: 'Find your next hire.' })).toBeVisible();
  expect(sheet.getByRole('link', { name: 'Post a job' })).toHaveAttribute('href', '/signup?role=contractor');
  worker.focus();
  await user.keyboard(' ');
  expect(worker).toHaveAttribute('aria-pressed', 'true');
  expect(sheet.getByRole('heading', { name: 'Find your next job.' })).toBeVisible();
  expect(sheet.getByRole('link', { name: 'Explore jobs' })).toHaveAttribute('href', '/jobs');
});

it('shows a still and manual controls under reduced motion, without carousel chrome in the artwork', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  try {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Home /></MemoryRouter>);
    const carousel = screen.getByRole('region', { name: 'Trades on Rozgar' });
    expect(within(carousel).getByRole('img', { name: /plumber/i })).toHaveAttribute('src', '/brand/trade-plumbing.svg');
    expect(within(carousel).queryByRole('button', { name: /slideshow/i })).not.toBeInTheDocument();
    expect(within(carousel).getByRole('button', { name: 'Next trade' })).toBeInTheDocument();
    expect(screen.queryByText(/figure 1|fig\. 1|still left at dusk/i)).not.toBeInTheDocument();
  } finally {
    vi.unstubAllGlobals();
  }
});
