import { render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { expect, it, vi } from 'vitest';
import Home from '.';

vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: null }) }));

it('lets a keyboard user explore every trade without replacing the image or the main actions', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Home /></MemoryRouter>);

  const work = screen.getByRole('link', { name: 'Find work' });
  const hire = screen.getAllByRole('link', { name: 'Post a job' })[0];
  const key = screen.getByRole('group', { name: 'Explore the trades in this illustration' });
  const overview = within(key).getByRole('button', { name: 'Full scene' });
  const frame = document.getElementById(overview.getAttribute('aria-controls'));
  const image = within(frame).getByRole('img', { name: /plumber.*electrician.*mason.*construction worker/i });
  const source = image.getAttribute('src');

  expect(overview).toHaveAttribute('aria-pressed', 'true');
  for (const [label, focus, action] of [
    ['Plumbing', 'plumbing', /valve opens/i],
    ['Electrical', 'electrical', /switches on a new light/i],
    ['Masonry', 'masonry', /lays the next brick/i],
    ['Construction', 'construction', /steel beam/i],
  ]) {
    const detail = within(key).getByRole('button', { name: label });
    detail.focus();
    await user.keyboard('{Enter}');
    expect(detail).toHaveFocus();
    expect(within(key).getAllByRole('button', { pressed: true })).toEqual([detail]);
    expect(frame).toHaveAttribute('data-study', focus);
    expect(screen.getByText(action, { selector: '[role=status]' })).toBeVisible();
    expect(within(frame).getByRole('img')).toBe(image);
  }
  expect(image).toHaveAttribute('src', source);
  expect(work).toHaveAttribute('href', '/jobs');
  expect(hire).toHaveAttribute('href', '/signup?role=contractor');

  overview.focus();
  await user.keyboard(' ');
  expect(overview).toHaveAttribute('aria-pressed', 'true');
  expect(frame).toHaveAttribute('data-study', 'all');
  expect(screen.getByText('One street, four trades', { selector: '[role=status]' })).toBeVisible();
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

it('selects a genuinely still illustration from the parent page for reduced motion', () => {
  render(<MemoryRouter future={{ v7_startTransition: true, v7_relativeSplatPath: true }}><Home /></MemoryRouter>);
  const illustration = screen.getByRole('img', { name: /four workers share one street/i });
  const source = illustration.closest('picture')?.querySelector('source');
  expect(source).toHaveAttribute('media', '(prefers-reduced-motion: reduce)');
  expect(source).toHaveAttribute('srcset', '/brand/worksite-plate-still.svg');
});
