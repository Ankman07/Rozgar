// Run before deploying: `npm run check:deploy`. Fails (exit code 1) while vercel.json still contains the placeholder
// __API_ORIGIN__, because the Content Security Policy there has to name the real API address: with the placeholder
// left in, the policy would block every call to the API (or, in report-only mode, report them all).
//
// It reads only vercel.json, prints no secret, and changes nothing.
import { readFileSync } from 'node:fs';
import path from 'node:path';
import { fileURLToPath, pathToFileURL } from 'node:url';

export const PLACEHOLDER = '__API_ORIGIN__';

// Returns a list of problems found in the text of vercel.json. Pure, so the test can use it.
export const checkVercelJson = (text) => {
  const problems = [];
  if (text.includes(PLACEHOLDER)) {
    problems.push(`vercel.json still contains the placeholder ${PLACEHOLDER}. Replace it with the origin of the API (https://..., no trailing slash).`);
  }
  try {
    JSON.parse(text);
  } catch {
    problems.push('vercel.json is not valid JSON.');
  }
  return problems;
};

// True only when the file is run directly (node scripts/checkDeploy.js), not when a test imports it.
const isMain = Boolean(process.argv[1]) && import.meta.url === pathToFileURL(process.argv[1]).href;
if (isMain) {
  const file = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../vercel.json');
  const problems = checkVercelJson(readFileSync(file, 'utf8'));
  if (problems.length > 0) {
    console.error(`check:deploy failed:\n- ${problems.join('\n- ')}`);
    process.exit(1);
  }
  console.log('check:deploy passed: vercel.json has no placeholder left.');
}
