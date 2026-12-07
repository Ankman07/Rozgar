import { existsSync, readFileSync } from 'node:fs';
import path from 'node:path';
import { describe, expect, it } from 'vitest';

// Vitest runs in the frontend folder. These files are served as they are, so reading them is the test.
const fromRoot = (...parts) => path.resolve(process.cwd(), ...parts);
const html = new DOMParser().parseFromString(readFileSync(fromRoot('index.html'), 'utf8'), 'text/html');
const meta = (key, value) => html.querySelector(`meta[${key}="${value}"]`)?.getAttribute('content');
const SITE = 'https://rozgar-xi.vercel.app';

describe('link previews', () => {
  it('has the Open Graph and Twitter tags, and a canonical link', () => {
    expect(meta('property', 'og:type')).toBe('website');
    expect(meta('property', 'og:site_name')).toBe('Rozgar');
    expect(meta('property', 'og:title')).toBe(html.title);
    expect(meta('property', 'og:description')).toBe(meta('name', 'description'));
    expect(meta('property', 'og:url')).toBe(`${SITE}/`);
    expect(meta('property', 'og:image:alt')).toBeTruthy();
    expect(meta('name', 'twitter:card')).toBe('summary_large_image');
    expect(html.querySelector('link[rel="canonical"]')?.getAttribute('href')).toBe(`${SITE}/`);
  });

  it('names an absolute https share image that exists and is 1200x630', () => {
    const image = meta('property', 'og:image');
    expect(image).toBe(`${SITE}/brand/og-image.png`);
    const png = readFileSync(fromRoot('public/brand/og-image.png'));
    expect([png.readUInt32BE(16), png.readUInt32BE(20)]).toEqual([1200, 630]); // width and height in the PNG header
  });
});

describe('files that browsers and crawlers ask for by name', () => {
  it('ships a real favicon.ico', () => {
    expect(existsSync(fromRoot('public/favicon.ico'))).toBe(true);
    expect([...readFileSync(fromRoot('public/favicon.ico')).subarray(0, 4)]).toEqual([0, 0, 1, 0]); // ICO signature
  });

  it('ships a robots.txt that allows crawling', () => {
    expect(readFileSync(fromRoot('public/robots.txt'), 'utf8')).toMatch(/User-agent: \*\s+Allow: \//);
  });
});
