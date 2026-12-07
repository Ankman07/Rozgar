import { readFileSync } from 'node:fs';
import path from 'node:path';
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vitest';
import WorksitePlate from './index';

const carousel = () => screen.getByRole('region', { name: 'Trades on Rozgar' });
const frame = () => carousel().querySelector('#worksite-figure');
const image = (id) => frame().querySelector(`img[src$="trade-${id}-640.webp"]`);
const active = (id) => {
  expect(carousel()).toHaveAttribute('data-active-trade', id);
  expect(within(frame()).getAllByRole('img')).toEqual([image(id)]);
};
const clock = (ms) => act(() => vi.advanceTimersByTime(ms));

afterEach(() => { vi.useRealTimers(); vi.unstubAllGlobals(); });

it('requests one next file, waits for its load, then moves through four responsive rasters and wraps', () => {
  vi.useFakeTimers();
  render(<WorksitePlate />);
  expect(frame().querySelectorAll('img')).toHaveLength(1);
  expect(image('plumbing')).toHaveAttribute('srcset', '/brand/trade-plumbing-640.webp 640w, /brand/trade-plumbing-1240.webp 1240w');
  fireEvent.load(image('plumbing'));
  clock(4500);
  active('plumbing');
  fireEvent.load(image('electrical'));
  active('electrical');
  for (const id of ['masonry', 'construction']) {
    clock(1400);
    fireEvent.load(image(id));
    clock(3100);
    active(id);
  }
  clock(4500);
  active('plumbing');
  expect(frame().querySelectorAll('img')).toHaveLength(4);
  expect(carousel().textContent.trim()).toBe('');
});

it('pauses while keyboard focus is inside, and honors the stop toggle after leaving', () => {
  vi.useFakeTimers();
  render(<WorksitePlate />);
  fireEvent.load(image('plumbing'));
  const pause = within(carousel()).getByRole('button', { name: 'Pause automatic image changes' });
  fireEvent.focus(pause);
  clock(4500);
  active('plumbing');
  fireEvent.click(pause);
  fireEvent.blur(pause);
  clock(10_000);
  active('plumbing');
  expect(frame().querySelectorAll('img')).toHaveLength(1);
  fireEvent.focus(pause);
  fireEvent.click(pause);
  fireEvent.blur(pause);
  clock(1400);
  fireEvent.load(image('electrical'));
  clock(3100);
  active('electrical');
});

it('does not warm or rotate offscreen and skips a failed upcoming file', () => {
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
  clock(1400);
  fireEvent.error(image('electrical'));
  clock(1400);
  fireEvent.load(image('masonry'));
  clock(3100);
  active('masonry');
  act(() => observe([{ isIntersecting: false, intersectionRatio: 0 }]));
  clock(10_000);
  active('masonry');
});

it('loads only the first still and exposes no motion control under reduced motion', () => {
  vi.useFakeTimers();
  vi.stubGlobal('matchMedia', () => ({ matches: true, addEventListener() {}, removeEventListener() {} }));
  render(<WorksitePlate />);
  fireEvent.load(image('plumbing'));
  clock(15_000);
  active('plumbing');
  expect(frame().querySelectorAll('img')).toHaveLength(1);
  expect(within(carousel()).queryByRole('button')).not.toBeInTheDocument();
});

it('cancels a pending load when the tab hides, then waits a fresh interval on return', () => {
  vi.useFakeTimers();
  const original = Object.getOwnPropertyDescriptor(document, 'hidden');
  Object.defineProperty(document, 'hidden', { value: false, configurable: true });
  try {
    render(<WorksitePlate />);
    fireEvent.load(image('plumbing'));
    clock(4500);
    Object.defineProperty(document, 'hidden', { value: true, configurable: true });
    fireEvent(document, new Event('visibilitychange'));
    fireEvent.load(image('electrical'));
    clock(10_000);
    active('plumbing');
    Object.defineProperty(document, 'hidden', { value: false, configurable: true });
    fireEvent(document, new Event('visibilitychange'));
    clock(4400);
    active('plumbing');
    clock(100);
    active('electrical');
  } finally {
    if (original) Object.defineProperty(document, 'hidden', original);
    else delete document.hidden;
  }
});

it('resumes when the button is pressed again, even though it still has focus (mouse and touch)', () => {
  vi.useFakeTimers();
  render(<WorksitePlate />);
  fireEvent.load(image('plumbing'));
  const pause = within(carousel()).getByRole('button', { name: 'Pause automatic image changes' });
  fireEvent.focus(pause);
  fireEvent.click(pause);
  expect(pause).toHaveAttribute('aria-pressed', 'true');
  fireEvent.click(pause);
  expect(pause).toHaveAttribute('aria-pressed', 'false');
  clock(1400);
  fireEvent.load(image('electrical'));
  clock(3100);
  active('electrical');
});

it('draws a pause button that pointer users can see and press (WCAG 2.2.2)', () => {
  // jsdom does no layout, so the stylesheet is what can be checked here; the real size needs a browser.
  const css = readFileSync(path.resolve(process.cwd(), 'src/components/WorksitePlate/WorksitePlate.module.css'), 'utf8');
  const rule = css.match(/^\.pause\s*\{([^}]*)\}/m)[1];
  expect(rule).not.toMatch(/clip-path|pointer-events:\s*none/);
  expect(rule).toMatch(/width:\s*2\.75rem/); // 44px
  expect(rule).toMatch(/height:\s*2\.75rem/);
});
