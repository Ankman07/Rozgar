import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import WorksitePlate from './index';

const carousel = () => screen.getByRole('region', { name: 'Trades on Rozgar' });
const frame = () => carousel().querySelector('#worksite-figure');
const image = (id) => frame().querySelector(`img[src$="trade-${id}.svg"]`);
const active = (id) => {
  expect(carousel()).toHaveAttribute('data-active-trade', id);
  expect(within(frame()).getAllByRole('img')).toEqual([image(id)]);
};
const clock = (ms) => act(() => vi.advanceTimersByTime(ms));

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('warms one next asset, waits for it if needed, then rotates through four separate files and wraps', () => {
  vi.useFakeTimers();
  render(<WorksitePlate />);
  expect(frame().querySelectorAll('img')).toHaveLength(1);
  fireEvent.load(image('plumbing'));
  clock(4500);
  active('plumbing'); // don't swap to a loading image
  fireEvent.load(image('electrical'));
  active('electrical');
  expect(frame()).toHaveAttribute('data-direction', 'forward');
  for (const id of ['masonry', 'construction']) {
    clock(850);
    fireEvent.load(image(id));
    clock(3650);
    active(id);
  }
  clock(4500);
  active('plumbing');
  expect(frame().querySelectorAll('img')).toHaveLength(4);
});

it('pauses when asked, keeps named steps available, and restarts only when asked', () => {
  vi.useFakeTimers();
  render(<WorksitePlate />);
  fireEvent.load(image('plumbing'));
  fireEvent.click(within(carousel()).getByRole('button', { name: 'Pause slideshow' }));
  clock(10_000);
  active('plumbing');
  fireEvent.click(within(carousel()).getByRole('button', { name: 'Previous trade' }));
  fireEvent.load(image('construction'));
  active('construction');
  expect(frame()).toHaveAttribute('data-direction', 'back');
  clock(10_000);
  active('construction');
  fireEvent.click(within(carousel()).getByRole('button', { name: 'Play slideshow' }));
  clock(4500);
  active('plumbing');
});

it('does not rotate or warm behind another view, and skips a failed image', () => {
  vi.useFakeTimers();
  let observe;
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback) { observe = callback; }
    observe() {}
    disconnect() {}
  });
  render(<WorksitePlate />);
  fireEvent.load(image('plumbing'));
  clock(10_000);
  expect(frame().querySelectorAll('img')).toHaveLength(1);
  act(() => observe([{ isIntersecting: true, intersectionRatio: .9 }]));
  clock(850);
  fireEvent.error(image('electrical'));
  clock(850);
  fireEvent.load(image('masonry'));
  clock(3650);
  active('masonry');
  act(() => observe([{ isIntersecting: false, intersectionRatio: 0 }]));
  clock(10_000);
  active('masonry');
});

it('never rotates or preloads under reduced motion and keeps manual selection available', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  render(<WorksitePlate />);
  fireEvent.load(image('plumbing'));
  clock(15_000);
  active('plumbing');
  expect(frame().querySelectorAll('img')).toHaveLength(1);
  expect(within(carousel()).queryByRole('button', { name: /slideshow/i })).not.toBeInTheDocument();
  fireEvent.click(within(carousel()).getByRole('button', { name: 'Next trade' }));
  fireEvent.load(image('electrical'));
  active('electrical');
});

it('suspends timers for a hidden document, then starts a fresh interval on return', () => {
  vi.useFakeTimers();
  const wasHidden = Object.getOwnPropertyDescriptor(document, 'hidden');
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  try {
    render(<WorksitePlate />);
    fireEvent.load(image('plumbing'));
    clock(4000);
    fireEvent.load(image('electrical'));
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    fireEvent(document, new Event('visibilitychange'));
    clock(10_000);
    active('plumbing');
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    fireEvent(document, new Event('visibilitychange'));
    clock(4400);
    active('plumbing');
    clock(100);
    active('electrical');
  } finally {
    if (wasHidden) Object.defineProperty(document, 'hidden', wasHidden);
    else delete document.hidden;
  }
});
