import { test } from 'node:test';
import assert from 'node:assert/strict';
import Job from '../models/Job.js';
import { jobCreateSchema, jobUpdateSchema, paySchema, skillsSchema } from '../validation/schemas.js';
import { normalizeLocation, normalizeSkill, normalizeSkills } from './jobFields.js';

// None of these tests connect to a database: validation runs in memory.
const aJob = (fields = {}) =>
  new Job({ title: 'Welder', description: 'Weld steel frames', postedBy: '64b64b64b64b64b64b64b64b', ...fields });

const errorPaths = async (job) => {
  try {
    await job.validate();
    return [];
  } catch (err) {
    return Object.keys(err.errors).sort();
  }
};

test('a skill is trimmed, lowercased and has its inner spaces collapsed', () => {
  assert.equal(normalizeSkill('  Arc   Welding '), 'arc welding');
});

test('skills are lowercased, trimmed, de-duplicated and stripped of empties', () => {
  assert.deepEqual(normalizeSkills([' Welding', 'WELDING', 'masonry ', '', '   ', 'Masonry']), ['welding', 'masonry']);
});

test('normalizeSkills leaves a non-array alone so the type error is still reported', () => {
  assert.equal(normalizeSkills('welding, masonry'), 'welding, masonry');
});

test('a location is normalized the same way', () => {
  assert.equal(normalizeLocation('  New   Delhi '), 'new delhi');
});

test('the model normalizes skills when it is built', () => {
  assert.deepEqual([...aJob({ skills: ['Welding ', 'welding', 'Masonry'] }).skills], ['welding', 'masonry']);
});

test('the model sets locationKey from location during validation', async () => {
  const job = aJob({ location: '  Pune ' });
  await job.validate();
  assert.equal(job.location, 'Pune'); // kept as typed (trimmed), for display
  assert.equal(job.locationKey, 'pune');
});

test('no location means no locationKey', async () => {
  const job = aJob();
  await job.validate();
  assert.equal(job.locationKey, undefined);
});

test('at most 15 skills are allowed', async () => {
  const fifteen = Array.from({ length: 15 }, (_, i) => `skill${i}`);
  assert.deepEqual(await errorPaths(aJob({ skills: fifteen })), []);
  assert.deepEqual(await errorPaths(aJob({ skills: [...fifteen, 'one more'] })), ['skills']);
});

test('a skill can be at most 40 characters', async () => {
  assert.deepEqual(await errorPaths(aJob({ skills: ['a'.repeat(40)] })), []);
  assert.equal((await errorPaths(aJob({ skills: ['a'.repeat(41)] }))).length, 1);
});

test('the model accepts valid pay', async () => {
  assert.deepEqual(await errorPaths(aJob({ pay: { min: 500, max: 800, period: 'day' } })), []);
  assert.deepEqual(await errorPaths(aJob({ pay: { min: 700, max: 700, period: 'month' } })), []);
});

test('the model rejects bad pay: max below min, negative, wrong period, missing parts', async () => {
  assert.deepEqual(await errorPaths(aJob({ pay: { min: 800, max: 500, period: 'day' } })), ['pay.max']);
  assert.ok((await errorPaths(aJob({ pay: { min: -1, max: 500, period: 'day' } }))).includes('pay.min'));
  assert.ok((await errorPaths(aJob({ pay: { min: 1, max: 5, period: 'week' } }))).includes('pay.period'));
  assert.ok((await errorPaths(aJob({ pay: { min: 1 } }))).includes('pay.max'));
});

test('zod: skills are normalized and limited', () => {
  assert.deepEqual(skillsSchema.parse([' Welding', 'WELDING', 'Masonry']), ['welding', 'masonry']);
  assert.equal(skillsSchema.safeParse(Array.from({ length: 16 }, (_, i) => `s${i}`)).success, false);
  assert.equal(skillsSchema.safeParse(['a'.repeat(41)]).success, false);
  assert.equal(skillsSchema.safeParse(['  ']).success, false);
  assert.equal(skillsSchema.safeParse('welding, masonry').success, false); // text is not a list
});

test('zod: pay must be real numbers with max at least min', () => {
  assert.equal(paySchema.safeParse({ min: 500, max: 800, period: 'day' }).success, true);
  assert.equal(paySchema.safeParse({ min: 800, max: 500, period: 'day' }).success, false);
  assert.equal(paySchema.safeParse({ min: -5, max: 500, period: 'day' }).success, false);
  assert.equal(paySchema.safeParse({ min: 500, max: 800, period: 'year' }).success, false);
  assert.equal(paySchema.safeParse({ min: '', max: 800, period: 'day' }).success, false); // "" is not quietly 0
  assert.equal(paySchema.safeParse({ min: '500', max: 800, period: 'day' }).success, false);
});

test('zod: the error for max below min points at pay.max', () => {
  const result = jobCreateSchema.safeParse({ title: 'T', description: 'D', pay: { min: 9, max: 1, period: 'day' } });
  assert.deepEqual(result.error.issues.map((issue) => issue.path.join('.')), ['pay.max']);
});

test('zod: a job without skills or pay is fine, and old payScale text is dropped', () => {
  const result = jobCreateSchema.safeParse({ title: 'T', description: 'D', payScale: '800/day' });
  assert.deepEqual(result.data, { title: 'T', description: 'D' });
});

test('zod: a job update takes the new fields and still needs at least one', () => {
  assert.deepEqual(jobUpdateSchema.parse({ skills: ['A'], pay: { min: 1, max: 2, period: 'month' } }), {
    skills: ['a'],
    pay: { min: 1, max: 2, period: 'month' },
  });
  assert.equal(jobUpdateSchema.safeParse({}).success, false);
});
