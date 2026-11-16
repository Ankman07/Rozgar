import { describe, expect, it } from 'vitest';
import { assertProductionEnv, productionEnvProblems } from './productionEnv';

const GOOD = { VITE_API_URL: 'https://api.rozgar-demo.example', VITE_TURNSTILE_SITE_KEY: '0x4FAKEfakefakefake' };

describe('productionEnvProblems', () => {
  it('accepts an https API address and a real-looking site key', () => {
    expect(productionEnvProblems(GOOD)).toEqual([]);
    expect(() => assertProductionEnv(GOOD)).not.toThrow();
  });

  it.each([
    ['missing', undefined, /VITE_API_URL is not set/],
    ['blank', '   ', /VITE_API_URL is not set/],
    ['http', 'http://api.rozgar-demo.example', /must start with https/],
    ['without a scheme', 'api.rozgar-demo.example', /must start with https/],
    ['with a trailing slash', 'https://api.rozgar-demo.example/', /must not end with/],
  ])('refuses a VITE_API_URL that is %s', (label, value, pattern) => {
    expect(productionEnvProblems({ ...GOOD, VITE_API_URL: value }).join(' ')).toMatch(pattern);
  });

  it('refuses a missing site key and each published test site key', () => {
    expect(productionEnvProblems({ ...GOOD, VITE_TURNSTILE_SITE_KEY: '' }).join(' ')).toMatch(/not set/);
    for (const key of ['1x00000000000000000000AA', '2x00000000000000000000AB', '1x00000000000000000000BB', '2x00000000000000000000BB', '3x00000000000000000000FF']) {
      expect(productionEnvProblems({ ...GOOD, VITE_TURNSTILE_SITE_KEY: key }).join(' ')).toMatch(/published test keys/);
    }
  });

  it('lists every problem at once, and the error names them', () => {
    expect(productionEnvProblems({})).toHaveLength(2);
    expect(() => assertProductionEnv({})).toThrow(/VITE_API_URL is not set[\s\S]*VITE_TURNSTILE_SITE_KEY is not set/);
  });

  it('never repeats a value in a message', () => {
    const problems = productionEnvProblems({ VITE_API_URL: 'http://recognisable-host.example/', VITE_TURNSTILE_SITE_KEY: '1x00000000000000000000AA' });
    expect(problems.join(' ')).not.toContain('recognisable-host');
    expect(problems.join(' ')).not.toContain('1x00000000000000000000AA');
  });
});
