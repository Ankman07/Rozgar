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

  return {
    motion,
    enter: () => act(() => notify([{ isIntersecting: true, intersectionRatio: 1 }])),
    leave: () => act(() => notify([{ isIntersecting: false, intersectionRatio: 0 }])),
  };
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
  let load;
  let originalConnection;

  beforeEach(() => {
    originalConnection = Object.getOwnPropertyDescriptor(navigator, 'connection');
    play = vi.spyOn(HTMLMediaElement.prototype, 'play').mockResolvedValue(undefined);
    pause = vi.spyOn(HTMLMediaElement.prototype, 'pause').mockImplementation(() => {});
    load = vi.spyOn(HTMLMediaElement.prototype, 'load').mockImplementation(() => {});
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
    fireEvent.playing(video);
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
    fireEvent.playing(video);

    act(() => {
      view.motion.matches = true;
      view.motion.dispatchEvent(new Event('change'));
    });
    expect(pause).toHaveBeenCalledTimes(1);
  });

  it('announces slow loading and keeps recovery focused after a media error without automatically retrying', async () => {
    const view = viewport();
    const user = userEvent.setup();
    render(<BrandFilm />);
    const video = film();
    view.enter();
    expect(screen.getByRole('status')).toHaveTextContent('Film loading');
    screen.getByRole('button', { name: 'Cancel load' }).focus();
    fireEvent.error(video);
    expectStill(video);
    expect(screen.getByRole('status')).toHaveTextContent('Film unavailable');
    expect(screen.getByRole('button', { name: 'Retry film' })).toHaveFocus();

    view.leave();
    view.enter();
    expectStill(video);
    await user.keyboard('{Enter}');
    expect(video).toHaveAttribute('src', '/brand/rozgar-assembly.mp4');
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.playing(video);
    expect(screen.getByRole('button', { name: 'Pause film' })).toHaveFocus();
    expect(load).toHaveBeenCalledTimes(1);
  });

  it('defers a late response while out of view, then resumes only while automatic intent remains', async () => {
    const view = viewport();
    const user = userEvent.setup();
    render(<BrandFilm />);
    const video = film();
    view.enter();
    view.leave();
    fireEvent.loadedData(video);
    expect(play).not.toHaveBeenCalled();
    view.enter();
    expect(play).toHaveBeenCalledTimes(1);
    fireEvent.playing(video);

    view.leave();
    expect(pause).toHaveBeenCalledTimes(1);
    fireEvent.pause(video);
    view.enter();
    expect(play).toHaveBeenCalledTimes(2);
    fireEvent.playing(video);
    await user.click(screen.getByRole('button', { name: 'Pause film' }));
    fireEvent.pause(video);
    view.leave();
    view.enter();
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('keeps an explicit way to play without an observer and after the browser declines playback', async () => {
    vi.stubGlobal('IntersectionObserver', undefined);
    play.mockRejectedValueOnce(new DOMException('Media gesture required', 'NotAllowedError'));
    const user = userEvent.setup();
    render(<BrandFilm />);
    expectStill(film());
    await user.click(screen.getByRole('button', { name: 'Play film' }));
    await screen.findByRole('button', { name: 'Play film' });
    await user.click(screen.getByRole('button', { name: 'Play film' }));
    expect(play).toHaveBeenCalledTimes(2);
  });

  it('retains a still after the user cancels loading even if the old request reports ready', async () => {
    const view = viewport();
    const user = userEvent.setup();
    render(<BrandFilm />);
    view.enter();
    await user.click(screen.getByRole('button', { name: 'Cancel load' }));
    fireEvent.loadedData(film());
    expectStill(film());
    expect(play).not.toHaveBeenCalled();
    view.leave();
    view.enter();
    expectStill(film());
  });
});
