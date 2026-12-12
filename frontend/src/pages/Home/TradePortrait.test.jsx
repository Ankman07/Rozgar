import { act, fireEvent, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { MemoryRouter } from 'react-router-dom';
import { afterEach, expect, it, vi } from 'vitest';
import Home from '.';
import TradePortrait from './TradePortrait';

vi.mock('../../auth/AuthContext', () => ({ useAuth: () => ({ user: null }) }));
afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

function setup() {
  const requests = [];
  vi.stubGlobal('Image', class { constructor() { requests.push(this); } });
  const onMode = vi.fn();
  render(<MemoryRouter><TradePortrait onMode={onMode} /></MemoryRouter>);
  return { requests, onMode, controls: screen.getByRole('group', { name: 'Trade portraits' }) };
}

it('moves keyboard focus into the mobile menu and back on Escape', async () => {
  const user = userEvent.setup();
  render(<MemoryRouter><Home /></MemoryRouter>);
  const trigger = screen.getByRole('button', { name: 'Open menu' });
  trigger.focus();
  await user.keyboard('{Enter}');
  const menu = screen.getByRole('navigation', { name: 'Main' });
  expect(within(menu).getByRole('link', { name: 'Browse jobs' })).toHaveFocus();
  await user.keyboard('{Escape}');
  expect(trigger).toHaveFocus();
  expect(trigger).toHaveAttribute('aria-expanded', 'false');
});

it('preserves one accessible name and destination per rolling trade label', () => {
  render(<MemoryRouter><Home /></MemoryRouter>);
  const directory = within(screen.getByRole('navigation', { name: 'Browse jobs by trade' }));
  expect(directory.getAllByRole('link')).toHaveLength(6);
  for (const name of ['Plumbing', 'Electrical', 'Masonry', 'Construction', 'Welding', 'Carpentry']) {
    expect(directory.getByRole('link', { name })).toHaveAttribute('href', '/jobs?q=' + name.toLowerCase());
  }
});

it('keeps the current trade link until the requested artwork loads and wraps in both directions', () => {
  const { requests, controls } = setup();
  fireEvent.keyDown(controls, { key: 'ArrowLeft' });
  expect(requests[0].src).toBe('/editions/construction-film.webp');
  expect(screen.getByRole('link', { name: 'Browse plumbing jobs' })).toHaveAttribute('href', '/jobs?q=plumbing');
  act(() => requests[0].onload());
  expect(screen.getByRole('link', { name: 'Browse construction jobs' })).toHaveAttribute('href', '/jobs?q=construction');
  fireEvent.click(screen.getByRole('button', { name: 'Next trade' }));
  act(() => requests[1].onload());
  expect(screen.getByRole('img', { name: /plumber/ })).toBeVisible();
});

it('drops a stale image request and leaves the board usable after a download error', () => {
  const { requests, onMode } = setup();
  const cinema = screen.getByRole('button', { name: 'Cinema mode' });
  fireEvent.click(cinema);
  fireEvent.click(screen.getByRole('button', { name: 'Next trade' }));
  expect(requests[0].onload).toBeNull();
  expect(requests[1].src).toBe('/editions/electrical.webp');
  act(() => requests[1].onerror());
  expect(screen.getByRole('alert')).toHaveTextContent('Portrait unavailable');
  expect(cinema).toHaveAttribute('aria-pressed', 'true');
  expect(screen.getByRole('link', { name: 'Browse plumbing jobs' })).toBeVisible();
  fireEvent.click(cinema);
  act(() => requests[2].onload());
  expect(onMode).toHaveBeenCalledWith(false);
  expect(cinema).toHaveAttribute('aria-pressed', 'false');
  expect(screen.queryByRole('alert')).toBeNull();
});

it('has a keyboard pause control instead of a close-up or detailed view', async () => {
  const user = userEvent.setup();
  setup();
  expect(screen.queryByRole('button', { name: /inspect|detailed view|zoom/i })).toBeNull();
  const pause = screen.getByRole('button', { name: 'Pause trade rotation' });
  pause.focus();
  await user.keyboard(' ');
  expect(pause).toHaveAccessibleName('Resume trade rotation');
  await user.keyboard('{Enter}');
  expect(pause).toHaveFocus();
  expect(pause).toHaveAccessibleName('Pause trade rotation');
});

const tick = ms => act(() => vi.advanceTimersByTime(ms));

it('starts in cinema and advances through four individual scenes on a five-second loop', () => {
  vi.useFakeTimers();
  const { requests } = setup();
  expect(screen.getByRole('button', { name: 'Cinema mode' })).toHaveAttribute('aria-pressed', 'true');
  const scene = () => screen.getByRole('img');
  expect(scene()).toHaveAttribute('src', '/editions/plumbing-film.webp');
  for (const id of ['electrical', 'masonry', 'construction', 'plumbing']) {
    const current = scene();
    tick(4999);
    expect(scene()).toBe(current);
    tick(1);
    const next = requests.at(-1);
    expect(next.src).toBe('/editions/' + id + '-film.webp');
    expect(scene()).toBe(current);
    act(() => next.onload());
    expect(scene()).toHaveAttribute('src', next.src);
    expect(screen.getByRole('link', { name: 'Browse ' + id + ' jobs' })).toHaveAttribute('href', '/jobs?q=' + id);
  }
});

it('cancels an in-flight automatic change on pause and keeps manual navigation working', () => {
  vi.useFakeTimers();
  const { requests } = setup();
  tick(5000);
  fireEvent.click(screen.getByRole('button', { name: 'Pause trade rotation' }));
  expect(requests[0].onload).toBeNull();
  tick(15000);
  expect(requests).toHaveLength(1);
  fireEvent.click(screen.getByRole('button', { name: 'Next trade' }));
  act(() => requests[1].onload());
  tick(5000);
  expect(requests).toHaveLength(2);
  fireEvent.click(screen.getByRole('button', { name: 'Resume trade rotation' }));
  tick(5000);
  expect(requests[2].src).toBe('/editions/masonry-film.webp');
});

it('keeps the focused link stable, then resumes and skips unavailable art', () => {
  vi.useFakeTimers();
  const { requests } = setup();
  const link = screen.getByRole('link', { name: 'Browse plumbing jobs' });
  fireEvent.focus(link);
  tick(6200);
  expect(requests).toHaveLength(0);
  fireEvent.blur(link);
  tick(5000);
  act(() => requests[0].onerror());
  expect(screen.getByRole('img')).toHaveAccessibleName(/plumber/);
  tick(5000);
  expect(requests[1].src).toBe('/editions/masonry-film.webp');
});

it('keeps cinema on with reduced motion, without automatic changes or particles', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true }));
  const { requests } = setup();
  tick(20000);
  expect(requests).toHaveLength(0);
  expect(screen.getByRole('img')).toHaveAttribute('src', '/editions/plumbing-film.webp');
  expect(document.querySelector('canvas')).toBeNull();
  fireEvent.click(screen.getByRole('button', { name: 'Next trade' }));
  act(() => requests[0].onload());
  expect(screen.getByRole('img')).toHaveAccessibleName(/electrician/);
});

it('keeps the homepage free of figure captions, media players and replay controls', () => {
  const { container } = render(<MemoryRouter><Home /></MemoryRouter>);
  expect(container.querySelector('video, audio, figcaption')).toBeNull();
  expect(container).not.toHaveTextContent(/figure\s*0?[12]|still (?:life|left) at dusk|replay film|detailed view/i);
  expect(screen.queryByRole('button', { name: /zoom|inspect|replay|detailed view/i })).toBeNull();
});
