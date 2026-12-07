import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Home from '.';

vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

it('keeps the job routes and a keyboard-operable pause, with no captions or icons in the carousel', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Home /></MemoryRouter>);
  const work = screen.getByRole('link', { name: 'Find work' });
  const hire = screen.getAllByRole('link', { name: 'Post a job' })[0];
  const carousel = screen.getByRole('region', { name: 'Trades on Rozgar' });
  const pause = within(carousel).getByRole('button', { name: 'Pause automatic image changes' });
  pause.focus();
  await user.keyboard('{Enter}');
  expect(pause).toHaveFocus();
  expect(pause).toHaveAttribute('aria-pressed', 'true');
  expect(within(carousel).getByRole('img')).toHaveAttribute('src', '/brand/trade-plumbing-640.webp');
  expect(carousel.textContent.trim()).toBe('');
  expect(carousel.querySelector('figcaption, button svg')).not.toBeInTheDocument();
  expect(work).toHaveAttribute('href', '/jobs');
  expect(hire).toHaveAttribute('href', '/signup?role=contractor');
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

it('shows a still image and requires no slideshow control under reduced motion', () => {
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  try {
    render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Home /></MemoryRouter>);
    const carousel = screen.getByRole('region', { name: 'Trades on Rozgar' });
    expect(within(carousel).getByRole('img', { name: /plumber/i })).toHaveAttribute('src', '/brand/trade-plumbing-640.webp');
    expect(within(carousel).queryByRole('button')).not.toBeInTheDocument();
    expect(carousel.textContent.trim()).toBe('');
  } finally {
    vi.unstubAllGlobals();
  }
});
