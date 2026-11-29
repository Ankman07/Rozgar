import { readFile, writeFile } from 'node:fs/promises';
import { pathToFileURL } from 'node:url';

// The animated SVG draws its settled pose by default. All motion lives in a single
// embedded stylesheet. Derive the still from the same vectors so detail never drifts.
export function settledPlate(svg) {
  if (!/<style\b[^>]*>[\s\S]*?@keyframes[\s\S]*?<\/style>/i.test(svg)) {
    throw new Error('Expected embedded animation styles in the worksite illustration.');
  }
  return svg.replace(/<style\b[^>]*>[\s\S]*?<\/style>/gi, '');
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const source = new URL('../public/brand/worksite-plate.svg', import.meta.url);
  const target = new URL('../public/brand/worksite-plate-still.svg', import.meta.url);
  await writeFile(target, settledPlate(await readFile(source, 'utf8')));
}
