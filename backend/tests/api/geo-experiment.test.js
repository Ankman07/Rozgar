import mongoose from 'mongoose';
import { beforeEach, describe, expect, test } from 'vitest';
import { runGeoExperiment } from '../../src/scripts/explainJobs.js';
import { nearbyCodes } from '../../src/utils/districts.js';
import { clearDatabase } from '../helpers/db.js';
import { makeContractor, makeJob } from '../helpers/factories.js';

// The benchmark that compares a list of nearby districts with a search by distance. Its times mean nothing here (a
// handful of jobs); what matters is that both ways are really the same search, and that it cleans up after itself.
const NEW_DELHI = 79;
const NAGPUR = 484;
const SCRATCH = 'jobs_geo_scratch';

const scratchExists = async () => (await mongoose.connection.db.listCollections({ name: SCRATCH }).toArray()).length > 0;

describe('the experiment behind "nearby is a list, not a distance"', () => {
  beforeEach(clearDatabase);

  test('all three ways find the same jobs, and the copy of the jobs is removed', async () => {
    const contractor = await makeContractor();
    const near = nearbyCodes(NEW_DELHI);
    for (const districtCode of near) await makeJob(contractor, { districtCode });
    await makeJob(contractor, { districtCode: NAGPUR });
    await makeJob(contractor, { districtCode: NEW_DELHI, status: 'closed' });
    await makeJob(contractor); // an old job without a district: it has no point on the map

    const { results, totals, sameJobs } = await runGeoExperiment();

    expect(totals).toEqual([near.length, near.length, near.length]);
    expect(sameJobs).toBe(true);
    expect(results).toHaveLength(4);
    expect(results.map((result) => result.nReturned)).toEqual([20, 20, 20, 20]);
    expect(await scratchExists()).toBe(false);
  });

  test('it refuses to touch a collection that was already there', async () => {
    const kept = mongoose.connection.db.collection(SCRATCH);
    await kept.insertOne({ note: 'not made by the benchmark' });
    try {
      await expect(runGeoExperiment()).rejects.toThrow('already exists. Nothing was changed.');
      expect(await kept.countDocuments()).toBe(1);
    } finally {
      await kept.drop();
    }
  });
});
