import { describe, expect, it } from 'vitest';
import { destinationFor } from './destination';

describe('destinationFor', () => {
  it('returns to the protected page the visitor asked for, keeping its query', () => {
    expect(destinationFor('/notifications', 'laborer')).toBe('/notifications');
    expect(destinationFor('/dashboard?tab=jobs#top', 'contractor')).toBe('/dashboard?tab=jobs#top');
    expect(destinationFor('/admin', 'admin')).toBe('/admin');
  });

  it('falls back to the role home for a page the role may not open', () => {
    expect(destinationFor('/admin', 'laborer')).toBe('/dashboard');
    expect(destinationFor('/dashboard', 'admin')).toBe('/admin');
  });

  it('never follows anything that is not a known page of this app', () => {
    for (const from of ['https://evil.example/', '//evil.example', '/\evil.example', 'javascript:alert(1)', '/nowhere', '/constructor', '', undefined, 42]) {
      expect(destinationFor(from, 'laborer')).toBe('/dashboard');
    }
  });
});
