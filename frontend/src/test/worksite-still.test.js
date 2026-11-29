import { readFile } from 'node:fs/promises';
import path from 'node:path';
import { expect, it } from 'vitest';
import { settledPlate } from '../../scripts/worksite-still.mjs';

it('keeps the reduced-motion drawing identical to the settled vectors with no animation', async () => {
  const file = (name) => readFile(path.resolve('public/brand', name), 'utf8');
  const [moving, still] = await Promise.all([file('worksite-plate.svg'), file('worksite-plate-still.svg')]);
  expect(still).toBe(settledPlate(moving));
  expect(still).not.toMatch(/@keyframes|\banimation\s*:|<animate(?:Transform|Motion)?\b/i);
});
