import { mkdtempSync, mkdirSync, rmSync, writeFileSync } from 'node:fs';
import { tmpdir } from 'node:os';
import path from 'node:path';
import { describe, expect, it } from 'vitest';
import { checkDesign, findHexColors } from '../../scripts/checkDesign.js';

describe('design colour tokens', () => {
  it('spots opaque and translucent colours, including gradient/var fallbacks, at the original lines', () => {
    const css = 'a {\n  color: #AbC;\n  --shade: #Ef01; background: linear-gradient(#010203, var(--edge, #AABBCCDD));\n}';
    expect(findHexColors(css).map(({ value, line }) => [value, line])).toEqual([
      ['#AbC', 2], ['#Ef01', 3], ['#010203', 3], ['#AABBCCDD', 3],
    ]);
  });

  it('ignores comments, quoted copy, selector IDs, URL fragments and non-colour hashes', () => {
    const css = [
      '/* colour legend: #aaa; */',
      '#abc:hover, a[href="#fed"] {',
      '  mask-image: url(/ink.svg#fff);',
      '  background-image: URL("data:image/svg+xml;utf8,<svg fill=\'#abcdef\'/>");',
      '  content: "Type #abc, not #def";',
      '  --sample: #abcde #abcdefg;',
      '}',
    ].join('\n');
    expect(findHexColors(css)).toEqual([]);
  });

  it('checks nested rules and leaves the column after a comment intact', () => {
    const css = '@media (min-width: 30rem) {\n.foo {\n  color: /* abc */ #123456;\n}\n}';
    expect(findHexColors(css)).toEqual([{ value: '#123456', line: 3, column: 20 }]);
    expect(findHexColors('@supports (color: #abc) { p { color: var(--ink); } }')).toHaveLength(1);
  });

  it('checks authored and public sheets, exempting only dependencies, outputs and the canonical token sheet', () => {
    const root = mkdtempSync(path.join(tmpdir(), 'rozgar-design-'));
    try {
      for (const dir of ['src/styles', 'src/cards', 'public', 'dist', 'node_modules']) {
        mkdirSync(path.join(root, dir), { recursive: true });
      }
      writeFileSync(path.join(root, 'src/styles/tokens.css'), ':root { --navy: #123456; }');
      for (const file of ['src/cards/tokens.css', 'public/landing.css', 'dist/styles.css', 'node_modules/other.css']) {
        writeFileSync(path.join(root, file), 'a { color: #abc; }');
      }
      writeFileSync(path.join(root, 'src/cards/chart.js'), 'const series = "#fff";');
      expect(checkDesign(root)).toEqual(['public/landing.css:1:12 #abc', 'src/cards/tokens.css:1:12 #abc']);
    } finally {
      rmSync(root, { recursive: true, force: true });
    }
  });
});
