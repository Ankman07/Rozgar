import { test } from 'vitest';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { districtName, nearbyCodes } from '../utils/districts.js';
import { createSeeder } from './seedJobs.js';

// Importing the script is safe: it only touches a database when it is run directly.
const NOW = Date.UTC(2026, 0, 1);
const contractorIds = Array.from({ length: 200 }, (_, i) => `contractor-${i}`);

const makeJobs = (count) => {
  const seeder = createSeeder();
  const contractors = seeder.contractors();
  return { contractors, jobs: Array.from({ length: count }, () => seeder.job(contractorIds, NOW)) };
};

// The digest was computed with the generator as it was BEFORE districts were added (commit 6c90798). If this fails,
// the benchmark data is no longer the data the numbers in docs/metrics.md were measured on. Do not update the
// digest to make it pass, unless everything in that file is measured again.
test('apart from the district, the seeded data is exactly what it was before districts existed', () => {
  const { contractors, jobs } = makeJobs(1000);
  const digest = createHash('sha256').update(JSON.stringify(contractors));
  for (const { districtCode: _added, ...job } of jobs) digest.update(JSON.stringify(job));
  assert.equal(digest.digest('hex'), 'fa5517f44d855bdd7679db75cf78e762f0bb73c965bb1890918a23997a9a99e7');
});

test('the same districts come out every time', () => {
  const codes = () => makeJobs(200).jobs.map((job) => job.districtCode);
  assert.deepEqual(codes(), codes());
});

test('about 60 in 100 jobs are in the district of their city and the rest are in a district near it', () => {
  // The names as the official list writes them, where they are not simply the name of the city.
  const official = { Delhi: 'New Delhi', Bengaluru: 'Bengaluru Urban', Kanpur: 'Kanpur Nagar', Aurangabad: 'Chhatrapati Sambhajinagar (Aurangabad)' };
  const { jobs } = makeJobs(10_000);

  const codesByCity = new Map();
  for (const { location, districtCode } of jobs) codesByCity.set(location, [...(codesByCity.get(location) ?? []), districtCode]);
  assert.equal(codesByCity.size, 30);

  let own = 0;
  for (const [city, codes] of codesByCity) {
    const home = codes.find((code) => districtName(code) === (official[city] ?? city));
    assert.ok(home, `no job in ${city} is in the district of ${city}`);
    const near = new Set(nearbyCodes(home));
    assert.ok(codes.every((code) => near.has(code)), `a job in ${city} is in a district that is not near it`);
    own += codes.filter((code) => code === home).length;
  }
  assert.ok(own > 5_800 && own < 6_200, `${own} of 10000 jobs are in their own district`);
});
