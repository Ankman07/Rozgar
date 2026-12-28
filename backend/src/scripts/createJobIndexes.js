// Builds the Job indexes declared in src/models/Job.js on the LOCAL benchmark database and prints how long each
// took, so the collection can be measured before and after. Run it directly:
//   ALLOW_DESTRUCTIVE_SCRIPTS=true node --env-file=.env src/scripts/createJobIndexes.js
// with MONGODB_URI=mongodb://localhost:27017/rozgar_bench_dev  (see src/scripts/README.md).
//
// SKIP_INDEX=<name> leaves one index out. That is how a new index is measured fairly: "before" is the database with
// every other index, not one with none. Run it again without SKIP_INDEX to add the missing one.
//
// With LANGUAGE_TEST=true it does something else instead: it copies a sample of jobs into two scratch
// collections (jobs_lang_english and jobs_lang_none), builds a text index with each language on them, and
// prints how a few searches behave. It never touches the jobs collection and refuses to run if a scratch
// collection already exists, so nothing is overwritten. The scratch collections are left in place.
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Job from '../models/Job.js';
import { assertBenchDatabase } from '../utils/benchSafety.js';
import { assertSafeToRun, isMainModule } from '../utils/safety.js';

const SCRIPT = 'createJobIndexes';

const buildIndexes = async () => {
  const collection = Job.collection;
  const skip = process.env.SKIP_INDEX;
  const wanted = Job.schema.indexes().filter(([, options]) => !skip || options.name !== skip);
  // A misspelled name would silently build everything, and the "before" numbers would really be "after" numbers.
  if (skip && wanted.length === Job.schema.indexes().length) throw new Error(`SKIP_INDEX: the Job model has no index named "${skip}". Nothing was changed.`);
  console.log(`Building ${wanted.length} indexes on ${collection.collectionName}${skip ? ` (without ${skip})` : ''}...`);

  for (const [fields, options] of wanted) {
    const name = options.name ?? Object.entries(fields).map(([key, dir]) => `${key}_${dir}`).join('_');
    const started = performance.now();
    await collection.createIndex(fields, options);
    console.log(`  ${name.padEnd(32)} ${(performance.now() - started).toFixed(0).padStart(7)} ms`);
  }

  const stats = await mongoose.connection.db.command({ collStats: collection.collectionName });
  console.log(`Documents: ${stats.count}. Data size: ${(stats.size / 1e6).toFixed(1)} MB. Total index size: ${(stats.totalIndexSize / 1e6).toFixed(1)} MB.`);
  for (const [name, bytes] of Object.entries(stats.indexSizes)) {
    console.log(`  ${name.padEnd(32)} ${(bytes / 1e6).toFixed(2).padStart(8)} MB`);
  }
};

// Searches whose result depends on how words are stemmed.
const LANGUAGE_QUERIES = ['plumber', 'plumbers', 'plumbing', 'plumb', 'welder', 'welding', 'weld', 'mistri', 'mazdoor', 'mistris', 'kaam', 'tankhwah'];
const SAMPLE_SIZE = 5000;

const languageTest = async () => {
  const db = mongoose.connection.db;
  const existing = new Set((await db.listCollections().toArray()).map((collection) => collection.name));
  for (const language of ['english', 'none']) {
    if (existing.has(`jobs_lang_${language}`)) {
      throw new Error(`Refusing to run ${SCRIPT}: the scratch collection jobs_lang_${language} already exists. Nothing was changed.`);
    }
  }

  const sample = await Job.collection.find({}, { sort: { _id: 1 } }).limit(SAMPLE_SIZE).toArray();
  console.log(`Copying the first ${sample.length} jobs (by _id) into each scratch collection.`);

  const results = {};
  for (const language of ['english', 'none']) {
    const scratch = db.collection(`jobs_lang_${language}`);
    await scratch.insertMany(sample);
    await scratch.createIndex(
      { title: 'text', description: 'text', skills: 'text' },
      { name: `text_${language}`, weights: { title: 10, skills: 5, description: 1 }, default_language: language }
    );
    results[language] = {};
    for (const term of LANGUAGE_QUERIES) {
      results[language][term] = await scratch.countDocuments({ $text: { $search: term } });
    }
  }

  console.log('\nMatching jobs per search term (out of 5000 sampled):');
  console.log(`| ${'term'.padEnd(10)} | english | none |`);
  for (const term of LANGUAGE_QUERIES) {
    console.log(`| ${term.padEnd(10)} | ${String(results.english[term]).padStart(7)} | ${String(results.none[term]).padStart(4)} |`);
  }
};

const main = async () => {
  process.env.MONGOOSE_AUTO_INDEX ??= 'false'; // indexes are built here, deliberately, not at connect time

  const uri = process.env.MONGODB_URI;
  assertSafeToRun(uri, { scriptName: SCRIPT }); // flag set, not srv, local host, name ends in _dev or _test
  assertBenchDatabase(uri, { scriptName: SCRIPT }); // and the name is exactly rozgar_bench_dev

  await connectDatabase(uri);
  try {
    if (process.env.LANGUAGE_TEST === 'true') await languageTest();
    else await buildIndexes();
  } finally {
    await mongoose.disconnect();
  }
};

if (isMainModule(import.meta.url)) {
  main().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
