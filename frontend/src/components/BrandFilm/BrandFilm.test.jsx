import { act, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import BrandFilm from '.';

function viewport({ reduce = false, height = 800, documentHeight = 2400, top = 760, scroll = 840 } = {}) {
  const motion = new EventTarget();
  motion.matches = reduce;
  const frames = new Map();
  let nextFrame = 0;

  vi.stubGlobal('matchMedia', () => motion);
  vi.stubGlobal('innerHeight', height);
  vi.stubGlobal('scrollY', scroll);
  vi.stubGlobal('requestAnimationFrame', (callback) => { frames.set(++nextFrame, callback); return nextFrame; });
  vi.stubGlobal('cancelAnimationFrame', (id) => frames.delete(id));
  vi.spyOn(document.documentElement, 'scrollHeight', 'get').mockReturnValue(documentHeight);
  const measure = vi.spyOn(HTMLElement.prototype, 'getBoundingClientRect').mockImplementation(() => ({ top, height: 340 }));

  return {
    measure,
    flush: () => act(() => { for (const [id, callback] of frames) { frames.delete(id); callback(); } }),
    scrollTo: (newTop, newScroll) => { top = newTop; vi.stubGlobal('scrollY', newScroll); window.dispatchEvent(new Event('scroll')); },
    preference: (value) => { motion.matches = value; act(() => motion.dispatchEvent(new Event('change'))); },
  };
}
const mark = () => screen.getByRole('img', { name: /Rozgar mark/ });
const progress = () => Number(mark().style.getPropertyValue('--join'));

afterEach(() => {
  vi.restoreAllMocks();
  vi.unstubAllGlobals();
});

describe('Rozgar mark assembly', () => {
  it('uses the approved mark without media, a player or an additional tab stop', () => {
    const { container } = render(<BrandFilm />);
    expect(mark().querySelector('img')).toHaveAttribute('src', '/brand/rozgar-mark.png');
    expect(container.querySelector('video, audio, button, figcaption, [tabindex]')).toBeNull();
  });

  it('assembles and reverses in direct response to native scroll progress', () => {
    const view = viewport();
    render(<BrandFilm />);
    view.flush();
    expect(progress()).toBe(0);
    expect(mark()).toHaveAttribute('data-scrubbing');

    view.scrollTo(565, 1035);
    view.flush();
    expect(progress()).toBeGreaterThan(.2);
    expect(progress()).toBeLessThan(.8);

    view.scrollTo(322, 1278);
    view.flush();
    expect(progress()).toBe(1);

    view.scrollTo(565, 1035);
    view.flush();
    expect(progress()).toBeGreaterThan(.2);
    expect(progress()).toBeLessThan(.8);
  });

  it('coalesces a burst of events into one measure and finishes even on a tall viewport', () => {
    const view = viewport({ height: 1250, documentHeight: 2200, top: 835, scroll: 700 });
    render(<BrandFilm />);
    view.flush();
    view.measure.mockClear();

    view.scrollTo(650, 885);
    view.scrollTo(635, 900);
    view.scrollTo(585, 950);
    view.flush();
    expect(view.measure).toHaveBeenCalledTimes(1);
    expect(progress()).toBe(1);
  });

  it('shows the still under reduced motion and reacts to preference changes without scrolling', () => {
    const view = viewport({ reduce: true });
    render(<BrandFilm />);
    view.flush();
    expect(mark()).not.toHaveAttribute('data-scrubbing');
    expect(view.measure).not.toHaveBeenCalled();

    view.preference(false);
    view.flush();
    expect(mark()).toHaveAttribute('data-scrubbing');
    view.preference(true);
    expect(mark()).not.toHaveAttribute('data-scrubbing');
    expect(mark().style.getPropertyValue('--join')).toBe('');
  });

  it('leaves the exact static mark in browsers without a motion preference API', () => {
    vi.stubGlobal('matchMedia', undefined);
    render(<BrandFilm />);
    expect(mark()).not.toHaveAttribute('data-scrubbing');
    expect(mark().querySelector('img')).toHaveAttribute('src', '/brand/rozgar-mark.png');
  });
});
