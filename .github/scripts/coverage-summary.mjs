// Prints a Markdown table of the coverage totals, for the job summary of a CI run:
//   node .github/scripts/coverage-summary.mjs backend/coverage/coverage-summary.json >> "$GITHUB_STEP_SUMMARY"
// It reads the file Vitest writes (the json-summary reporter), uses no packages, and prints numbers only:
// coverage says which lines ran, not whether the tests checked anything.
import { readFileSync } from 'node:fs';

const file = process.argv[2];
let total;
try {
  total = JSON.parse(readFileSync(file, 'utf8')).total;
} catch {
  console.log(`### Coverage\n\nNo coverage summary was found at \`${file}\` (the tests may have failed before it was written).`);
  process.exit(0);
}

const row = (name) => `| ${name} | ${total[name].pct}% | ${total[name].covered} / ${total[name].total} |`;
console.log(
  [
    '### Backend coverage (`src/`)',
    '',
    '| measure | share covered | covered / counted |',
    '| --- | --- | --- |',
    row('lines'),
    row('branches'),
    row('functions'),
    row('statements'),
    '',
    'Coverage shows which code ran during the tests, not whether the tests checked the result. There is no minimum: the build does not fail on a low number.',
  ].join('\n')
);
