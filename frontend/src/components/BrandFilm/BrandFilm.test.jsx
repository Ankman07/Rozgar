import { act, fireEvent, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import BrandFilm from '.';

function mediaPreference(matches) {
  const preference = new EventTarget();
  preference.matches = matches;
  return preference;
}

function viewport({ reducedMotion = false, reducedData = false, saveData = false } = {}) {
  const motion = mediaPreference(reducedMotion);
  const data = mediaPreference(reducedData);
  const connection = new EventTarget();
  connection.saveData = saveData;
  let notify;

  vi.stubGlobal('matchMedia', (query) => query.includes('motion') ? motion : data);
  vi.stubGlobal('IntersectionObserver', class {
    constructor(callback) {
      notify = callback;
    }
    observe() {}
    disconnect() {}
  });
  Object.defineProperty(navigator, 'connection', { configurable: true, value: connection });

  return { motion, enter: () => act(() => notify([{ isIntersecting: true }])), leave: () => act(() => notify([{ isIntersecting: false }])) };
}

function film() {
  return screen.getByLabelText('The two parts of the Rozgar mark assembling');
}

function expectStill(video) {
  expect(video.getAttribute('poster')).toEqual(expect.stringMatching(/\/brand\/.+\.(webp|png|jpe?g)$/));
  expect(video).not.toHaveAttribute('src');
  expect(video).toHaveAttribute('preload', 'none');
}

describe('BrandFilm', () => {
  let play;
  let pause;
  let originalConnection;

  beforeEach(() => {
    originalConnection = Object.getOwnPropertyDescriptor(navigator, 'connection');
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
  });

  afterEach(() => {
    vi.unstubAllGlobals();
    if (originalConnection) Object.defineProperty(navigator, 'connection', originalConnection);
    else Reflect.deleteProperty(navigator, 'connection');
  });

  it('does not fetch or play offscreen, then requests and plays the local silent clip when visible', () => {
    const view = viewport();
    render(<BrandFilm />);
    const video = film();

    view.leave();
    expectStill(video);
    expect(play).not.toHaveBeenCalled();

    view.enter();
    expect(video.getAttribute('src')).toEqual(expect.stringMatching(/^\/brand\/.+\.mp4$/));
    expect(video.muted).toBe(true);
    expect(video).toHaveAttribute('playsinline');
    expect(play).not.toHaveBeenCalled();

    fireEvent.loadedData(video);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it.each([
    ['reduced motion', { reducedMotion: true }],
    ['reduced data preference', { reducedData: true }],
    ['browser data saver', { saveData: true }],
  ])('keeps the poster for %s until the person explicitly opts in', async (_name, choice) => {
    const view = viewport(choice);
    const user = userEvent.setup();
    render(<BrandFilm />);
    const video = film();

    view.enter();
    expectStill(video);
    expect(play).not.toHaveBeenCalled();

    const control = screen.getByRole('button', { name: 'Play film' });
    control.focus();
    await user.keyboard('{Enter}');
    expect(video).toHaveAttribute('src');
    fireEvent.loadedData(video);
    expect(play).toHaveBeenCalledTimes(1);
  });

  it('pauses the current play and rewinds before replay after the clip ends', async () => {
    const view = viewport();
    const user = userEvent.setup();
    render(<BrandFilm />);
    const video = film();
    view.enter();
    fireEvent.loadedData(video);
    fireEvent.play(video);
    await user.click(screen.getByRole('button', { name: 'Pause film' }));
    expect(pause).toHaveBeenCalledTimes(1);
    fireEvent.pause(video);
    expect(screen.getByRole('button', { name: 'Play film' })).toBeEnabled();

    video.currentTime = 5;
    fireEvent.ended(video);
    await user.click(screen.getByRole('button', { name: 'Replay film' }));
    expect(video.currentTime).toBe(0);
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('pauses an auto-played clip if reduced motion is enabled during the visit', () => {
    const view = viewport();
    render(<BrandFilm />);
    const video = film();
    view.enter();
    fireEvent.loadedData(video);
    fireEvent.play(video);

    act(() => {
      view.motion.matches = true;
      view.motion.dispatchEvent(new Event('change'));
    });
    expect(pause).toHaveBeenCalledTimes(1);
  });
});
