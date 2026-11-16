import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath } from 'node:url';
import { describe, expect, it } from 'vitest';
import { definedRoutes } from '../helpers/routes.js';
import { ROUTE_TABLE } from '../helpers/routeTable.js';
import { CALLERS } from '../helpers/world.js';

// docs/test-matrix.md is written by hand, so this test keeps it honest: it must list every route the app defines,
// every test it names must exist, and the number of GAP cells it states must be the number of GAP cells it has.

const here = path.dirname(fileURLToPath(import.meta.url));
const matrix = readFileSync(path.resolve(here, '../../../docs/test-matrix.md'), 'utf8');
const COLUMNS = ['2xx', '400', '401', '403', '404', '409', '429'];

const rows = matrix
  .split('\n')
  .filter((line) => /^\| (GET|POST|PATCH|DELETE) \//.test(line))
  .map((line) => {
    const cells = line.split('|').slice(1, -1).map((cell) => cell.trim());
    return { endpoint: cells[0], cells: Object.fromEntries(COLUMNS.map((column, i) => [column, cells[i + 1]])) };
  });

const testFileText = (name) => readFileSync(path.resolve(here, `${name}.test.js`), 'utf8');

describe('docs/test-matrix.md', () => {
  it('has a row for every route the app defines, and only those', () => {
    expect(rows.map((row) => row.endpoint).sort()).toEqual(definedRoutes().routes);
  });

  it('every cell is a known marker or names a test that exists', () => {
    const problems = [];
    for (const row of rows) {
      for (const [column, cell] of Object.entries(row.cells)) {
        if (['n/a', 'GAP', 'SHARED'].includes(cell)) continue;
        const reference = /^\[([\w.-]+)\] (.+)$/.exec(cell);
        if (!reference) {
          problems.push(`${row.endpoint} ${column}: "${cell}" is not n/a, GAP, SHARED or [file] title`);
          continue;
        }
        const [, file, title] = reference;
        if (file === 'authorization') {
          // The table-driven tests: the cell's status must be one the route table really expects for some caller.
          const tableRow = ROUTE_TABLE.find((entry) => `${entry.method} ${entry.pattern}` === row.endpoint);
          const statuses = CALLERS.map((caller) => String(tableRow?.expected[caller]));
          if (!statuses.includes(title.trim())) problems.push(`${row.endpoint} ${column}: the route table has no ${title} for this route`);
          continue;
        }
        let text;
        try {
          text = testFileText(file);
        } catch {
          problems.push(`${row.endpoint} ${column}: there is no test file ${file}.test.js`);
          continue;
        }
        if (!text.includes(title)) problems.push(`${row.endpoint} ${column}: no test in ${file}.test.js contains "${title}"`);
      }
    }
    expect(problems).toEqual([]);
  });

  it('puts a marker or a test in every cell that the status can occur in, and the cell for 429 is SHARED or a test', () => {
    for (const row of rows) {
      expect(Object.keys(row.cells).sort()).toEqual([...COLUMNS].sort()); // (JavaScript lists number-like keys first)
      for (const cell of Object.values(row.cells)) expect(cell).toBeTruthy();
      expect(row.cells['429']).not.toBe('n/a'); // the general limit applies to every route
    }
  });

  it('states the number of GAP cells and SHARED cells correctly', () => {
    const all = rows.flatMap((row) => Object.values(row.cells));
    const gaps = all.filter((cell) => cell === 'GAP').length;
    const shared = all.filter((cell) => cell === 'SHARED').length;
    expect(matrix).toContain(`**GAP cells: ${gaps}.**`);
    expect(matrix).toContain(`cells (429 covered only through the one shared middleware, not tested on that route): ${shared}.`);
    expect(matrix).toContain(`**Totals:** ${rows.length} endpoints`);
  });
});
