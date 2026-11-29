// Dependency-free source check. Do not mistake an SVG fragment, selector or a literal
// piece of interface copy for a colour. Preserve offsets so a failure points to the edit.
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

const tokenFile = 'src/styles/tokens.css';
// Vite outputs, dependency code and test reports aren't authored styles. Public
// sheets *are*: a later page must not bypass the palette by moving a CSS file.
const generated = new Set(['node_modules', 'dist', 'coverage', 'test-results', 'playwright-report']);
const noise = /\/\*[\s\S]*?(?:\*\/|$)|\burl\(\s*(?:"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'|(?:\\[\s\S]|[^)\\])*)\s*\)|"(?:\\[\s\S]|[^"\\])*"|'(?:\\[\s\S]|[^'\\])*'/gi;
const hex = /(?<!\\)#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{4}|[\da-f]{3})(?![\w-])/gi;

export function findHexColors(css) {
  const masked = css.replace(noise, (span) => span.replace(/[^\n]/g, ' '));
  const found = [];
  for (const chunk of masked.matchAll(/([^{};]+)([{};]|$)/g)) {
    const [, text, end] = chunk;
    // Plain rules end in "{": "#abc:hover" is a selector, not a colour.
    // A @supports condition may itself contain a literal, before its opening brace.
    if (end === '{' ? !/^\s*@supports\b/i.test(text) : !/^\s*[-\w]+\s*:/.test(text)) continue;
    for (const match of text.matchAll(hex)) {
      const pos = chunk.index + match.index;
      const line = masked.slice(0, pos).split('\n').length;
      found.push({ value: match[0], line, column: pos - masked.lastIndexOf('\n', pos - 1) });
    }
  }
  return found;
}

export function checkDesign(root) {
  const errors = [];
  const visit = (dir) => {
    const entries = readdirSync(dir, { withFileTypes: true }).sort((a, b) => a.name.localeCompare(b.name));
    for (const entry of entries) {
      const file = path.join(dir, entry.name);
      if (entry.isDirectory()) {
        if (!generated.has(entry.name) && !entry.name.startsWith('.')) visit(file);
        continue;
      }
      if (!entry.isFile() || !/\.css$/i.test(entry.name)) continue;
      const relative = path.relative(root, file).split(path.sep).join('/');
      if (relative === tokenFile) continue;
      for (const match of findHexColors(readFileSync(file, 'utf8'))) {
        errors.push(relative + ':' + match.line + ':' + match.column + ' ' + match.value);
      }
    }
  };
  visit(root);
  return errors;
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const root = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '..');
  const errors = checkDesign(root);
  if (errors.length) {
    console.error('Use a semantic colour token instead of a hex literal:\n' + errors.join('\n'));
    process.exitCode = 1;
  } else {
    console.log('check:design passed: source CSS keeps hex colours in ' + tokenFile + '.');
  }
}
