#!/usr/bin/env node
// Optional local visual-review tool; not part of the frontend bundle or CI.
// Node 22+, Chromium/Chrome, ffmpeg. Captures the exact SVG CSS frames with no live app or network dependencies.
import { spawn } from 'node:child_process';
import { once } from 'node:events';
import { mkdtemp, readFile, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join, resolve } from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';
import { setTimeout as wait } from 'node:timers/promises';

const [output = join(tmpdir(), 'rozgar-worksite.mp4'), svg = fileURLToPath(new URL('../public/brand/worksite-plate.svg', import.meta.url))] = process.argv.slice(2);
if (!output.endsWith('.mp4') || !svg.endsWith('.svg')) throw new Error('Usage: node scripts/capture-worksite.mjs [output.mp4] [input.svg]');
if (!globalThis.WebSocket) throw new Error('Use Node 22+ for the optional capture script.');
await readFile(svg); // Fail before opening either process if the input doesn't exist.
const profile = await mkdtemp(join(tmpdir(), 'rozgar-worksite-capture-'));
let browser, encoder, socket;
const fps = 24;
const commandTimeout = 12_000;

try {
  browser = spawn(process.env.CHROMIUM_BIN || 'google-chrome', [
    '--headless', '--no-first-run', '--disable-background-networking',
    '--disable-component-update', '--disable-dev-shm-usage', '--remote-debugging-port=0',
    `--user-data-dir=${profile}`, 'about:blank',
  ], { stdio: 'ignore' });
  let browserError;
  browser.on('error', error => { browserError = error; });
  let port;
  for (let i = 0; i < 100 && !port; i++) {
    if (browserError) throw browserError;
    port = Number((await readFile(join(profile, 'DevToolsActivePort'), 'utf8').catch(() => '')).split('\n')[0]);
    if (!port) await wait(75);
  }
  if (!port) throw new Error('The local Chromium DevTools endpoint did not start.');
  const pages = await fetch(`http://127.0.0.1:${port}/json/list`, { signal: AbortSignal.timeout(commandTimeout) }).then(r => r.json());
  const target = pages.find(page => page.type === 'page');
  if (!target?.webSocketDebuggerUrl) throw new Error('Chromium has no local capture tab.');
  socket = new WebSocket(target.webSocketDebuggerUrl);
  await new Promise((done, fail) => {
    socket.addEventListener('open', done, { once: true });
    socket.addEventListener('error', fail, { once: true });
  });

  let serial = 0;
  const pending = new Map();
  socket.addEventListener('message', e => {
    const msg = JSON.parse(e.data);
    const request = pending.get(msg.id);
    if (!request) return;
    pending.delete(msg.id);
    clearTimeout(request.timer);
    if (msg.error) request.reject(new Error(msg.error.message));
    else request.resolve(msg.result);
  });
  const send = (method, params = {}) => new Promise((resolveCall, reject) => {
    const id = ++serial;
    const timer = setTimeout(() => { pending.delete(id); reject(new Error(`Chromium timed out: ${method}`)); }, commandTimeout);
    pending.set(id, { resolve: resolveCall, reject, timer });
    socket.send(JSON.stringify({ id, method, params }));
  });
  const evaluate = async expression => {
    const result = await send('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
    if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description || result.exceptionDetails.text);
    return result.result.value;
  };
  await send('Page.enable');
  await send('Emulation.setDeviceMetricsOverride', { width: 620, height: 520, deviceScaleFactor: 1, mobile: false });
  await send('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'no-preference' }] });
  await send('Page.navigate', { url: pathToFileURL(resolve(svg)).href });
  let duration = 0;
  for (let i = 0; i < 60 && !duration; i++) {
    duration = await evaluate(`(() => {
      if (document.documentElement.localName !== 'svg' || document.readyState !== 'complete') return 0;
      globalThis.captureAnimations = document.getAnimations();
      for (const animation of captureAnimations) animation.pause();
      return Math.max(0, ...captureAnimations.map(a => a.effect.getComputedTiming().endTime).filter(Number.isFinite));
    })()`);
    if (!duration) await wait(40);
  }
  if (!duration) throw new Error('This SVG did not create an animation to capture.');
  const frames = Math.ceil((duration + 600) / 1000 * fps);
  encoder = spawn(process.env.FFMPEG_BIN || 'ffmpeg', [
    '-v', 'error', '-n', '-f', 'image2pipe', '-framerate', String(fps), '-i', 'pipe:0',
    '-frames:v', String(frames), '-c:v', 'libx264', '-pix_fmt', 'yuv420p', '-movflags', '+faststart', resolve(output),
  ], { stdio: ['pipe', 'ignore', 'inherit'] });
  const encoded = once(encoder, 'exit');
  // FFmpeg might report an existing destination while Chromium is on the next frame.
  encoded.catch(() => {});
  encoder.stdin.on('error', () => {});

  for (let i = 0; i < frames; i++) {
    if (encoder.exitCode !== null || encoder.stdin.destroyed) throw new Error('Encoding stopped. Choose a new MP4 output name and check FFmpeg.');
    await evaluate(`new Promise(resolve => {
      for (const a of captureAnimations) a.currentTime = ${i * 1000 / fps};
      requestAnimationFrame(() => requestAnimationFrame(resolve));
    })`);
    const { data } = await send('Page.captureScreenshot', { format: 'png', fromSurface: true });
    if (!encoder.stdin.write(Buffer.from(data, 'base64'))) await once(encoder.stdin, 'drain');
  }
  encoder.stdin.end();
  const [status] = await encoded;
  if (status !== 0) throw new Error(`FFmpeg exited with code ${status}.`);
  console.log(`Recorded ${frames} rendered frames at ${fps}fps: ${resolve(output)}`);
} finally {
  socket?.close();
  if (encoder?.exitCode === null) encoder.kill();
  if (browser?.exitCode === null) {
    browser.kill();
    await Promise.race([once(browser, 'exit').catch(() => {}), wait(1000)]);
  }
  await rm(profile, { recursive: true, force: true, maxRetries: 2, retryDelay: 100 });
}
