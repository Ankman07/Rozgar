// Seeds a LOCAL benchmark database with contractors and jobs so search and indexes can be measured.
// Run it once, directly:  ALLOW_DESTRUCTIVE_SCRIPTS=true node --env-file=.env src/scripts/seedJobs.js
// with MONGODB_URI=mongodb://localhost:27017/rozgar_bench_dev  (see src/scripts/README.md).
//
// It inserts data directly with insertMany (100,000 requests to the API would be far too slow). It never
// deletes or overwrites anything: it refuses to run unless the jobs and contractors collections are empty,
// and unless the database is named exactly rozgar_bench_dev on a local host.
import mongoose from 'mongoose';
import { connectDatabase } from '../config/db.js';
import Contractor from '../models/Contractor.js';
import Job from '../models/Job.js';
import { assertSeedAllowed, parseSeedCount } from '../utils/benchSafety.js';
import { nearbyCodes } from '../utils/districts.js';
import { isMainModule } from '../utils/safety.js';

const SCRIPT = 'seedJobs';
const BATCH_SIZE = 5000;
const CONTRACTORS = 200;
const SEED = 20240611; // fixed, so the same data is produced every time
// Districts were added later, and have a random stream of their own. A generator gives its numbers in one fixed
// order, so a single extra draw from the first stream would change every job after it, and the measurements in
// docs/metrics.md from before districts could no longer be compared with new ones. Give the next new field its own
// stream too.
const DISTRICT_SEED = 20261226;

// A small seeded pseudo-random generator (mulberry32), written inline so no library is needed.
const makeRandom = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

const TITLES = [
  'Plumber', 'Electrician', 'Mason', 'Carpenter', 'Welder', 'Painter', 'Driver', 'Cook', 'Cleaner', 'Security Guard',
  'Helper', 'Fitter', 'Technician', 'Mechanic', 'Tailor', 'Gardener', 'Loader', 'Supervisor', 'Foreman', 'Tile Setter',
  'Roofer', 'Scaffolder', 'Crane Operator', 'Machine Operator', 'Warehouse Worker', 'Delivery Rider', 'Housekeeping Staff',
  'Site Assistant', 'Bar Bender', 'Shuttering Carpenter', 'AC Technician', 'Lift Technician', 'Pump Operator',
  'Boiler Operator', 'Packer', 'Steel Fixer', 'Glazier', 'Bricklayer', 'Plasterer', 'Road Roller Operator',
];

const SKILLS = [
  'plumbing', 'pipe fitting', 'electrical wiring', 'panel repair', 'masonry', 'bricklaying', 'plastering', 'carpentry',
  'shuttering', 'welding', 'arc welding', 'gas cutting', 'painting', 'wall putty', 'driving', 'heavy vehicle license',
  'cooking', 'tandoor', 'cleaning', 'housekeeping', 'security', 'night shift', 'loading', 'unloading', 'fitting',
  'machine operation', 'cnc operation', 'tailoring', 'gardening', 'tiling', 'roofing', 'scaffolding', 'crane operation',
  'forklift', 'warehouse', 'delivery', 'two wheeler license', 'steel fixing', 'bar bending', 'glass fitting', 'ac repair',
  'lift maintenance', 'pump repair', 'boiler operation', 'packing', 'road work', 'blueprint reading', 'measuring',
  'safety rules', 'first aid', 'hindi', 'marathi', 'tamil', 'telugu', 'bengali', 'gujarati', 'supervision', 'billing',
  'stock keeping', 'mobile app use',
];

const CITIES = [
  'Mumbai', 'Delhi', 'Bengaluru', 'Hyderabad', 'Ahmedabad', 'Chennai', 'Kolkata', 'Pune', 'Jaipur', 'Surat', 'Lucknow',
  'Kanpur', 'Nagpur', 'Indore', 'Thane', 'Bhopal', 'Visakhapatnam', 'Patna', 'Vadodara', 'Ghaziabad', 'Ludhiana', 'Agra',
  'Nashik', 'Faridabad', 'Meerut', 'Rajkot', 'Varanasi', 'Srinagar', 'Aurangabad', 'Dhanbad',
];

// The main district of each city, as its LGD code.
const CITY_DISTRICTS = {
  Mumbai: 482, Delhi: 79, Bengaluru: 525, Hyderabad: 507, Ahmedabad: 438, Chennai: 568, Kolkata: 315, Pune: 490,
  Jaipur: 102, Surat: 459, Lucknow: 162, Kanpur: 157, Nagpur: 484, Indore: 410, Thane: 497, Bhopal: 396,
  Visakhapatnam: 520, Patna: 212, Vadodara: 461, Ghaziabad: 145, Ludhiana: 36, Agra: 118, Nashik: 487, Faridabad: 60,
  Meerut: 169, Rajkot: 457, Varanasi: 187, Srinagar: 13, Aurangabad: 469, Dhanbad: 325,
};
const OWN_DISTRICT_SHARE = 0.6; // the rest go to a neighbour, so a nearby search has something extra to find

const OPENINGS = [
  'We need an experienced {title} for a site in {city}.',
  'Urgent opening for a reliable {title} in {city}.',
  'A growing company in {city} is hiring a {title}.',
  'Looking for a hardworking {title} to join our team near {city}.',
  'Immediate joining for a {title}, work location {city}.',
];
const DUTIES = [
  'The work involves {skill} and {skill2} every day.',
  'You should be comfortable with {skill} and some {skill2}.',
  'Daily tasks include {skill}, with {skill2} when needed.',
  'Knowledge of {skill} is a must; {skill2} is a plus.',
];
const TERMS = [
  'Work is six days a week and weekly payment is possible.',
  'Food and a place to stay can be arranged for the right person.',
  'Safety equipment is provided and overtime is paid.',
  'Steady work for several months on a large project.',
  'Bring your own basic tools; training is given for the rest.',
  'Payment on time, no deductions, and a friendly supervisor.',
];
// A few Hindi words in Latin letters, so the text-index language test has something to find.
const HINDI = [
  'Kaam turant shuru hoga, mistri aur mazdoor dono chahiye.',
  'Achhi tankhwah aur samay par paisa milega.',
  'Anubhav wale karigar ko pehle mauka diya jayega.',
];

const pick = (random, list) => list[Math.floor(random() * list.length)];
const fill = (template, values) => template.replace(/\{(\w+)\}/g, (_, key) => values[key]);

const makeJob = (random, contractorIds, now) => {
  const title = pick(random, TITLES);
  const city = pick(random, CITIES);
  const skillCount = 1 + Math.floor(random() * 4);
  const skills = Array.from({ length: skillCount }, () => pick(random, SKILLS));
  const values = { title: title.toLowerCase(), city, skill: skills[0], skill2: pick(random, SKILLS) };

  const sentences = [fill(pick(random, OPENINGS), values), fill(pick(random, DUTIES), values), pick(random, TERMS)];
  if (random() < 0.1) sentences.push(pick(random, HINDI));

  // About 5 in 100 jobs list no pay. Of the rest, 7 in 10 pay per day and 3 in 10 per month.
  let pay;
  if (random() >= 0.05) {
    if (random() < 0.7) {
      const min = 400 + 50 * Math.floor(random() * 17); // 400 to 1200
      pay = { min, max: min + 100 + 50 * Math.floor(random() * 11), period: 'day' };
    } else {
      const min = 9000 + 500 * Math.floor(random() * 43); // 9000 to 30000
      pay = { min, max: min + 2000 + 500 * Math.floor(random() * 17), period: 'month' };
    }
  }

  // Posted at a random hour in the last 180 days. Rounding to the hour means many jobs share a createdAt,
  // which is exactly the situation where a sort without an _id tiebreaker is unstable.
  const hoursAgo = Math.floor(random() * 180 * 24);
  const createdAt = new Date(Math.floor(now / 3_600_000) * 3_600_000 - hoursAgo * 3_600_000);

  return {
    title,
    description: sentences.join(' '),
    skills,
    ...(pay && { pay }),
    location: city,
    status: random() < 0.9 ? 'open' : 'closed',
    postedBy: pick(random, contractorIds),
    createdAt,
  };
};

const pickDistrict = (random, city) => {
  const [own, ...neighbours] = nearbyCodes(CITY_DISTRICTS[city]);
  return random() < OWN_DISTRICT_SHARE ? own : pick(random, neighbours);
};

// Everything random about the data, apart from the database, so a test can check it without one. The contractors
// must be made first: they and the jobs draw from the same stream.
export const createSeeder = () => {
  const random = makeRandom(SEED);
  const districtRandom = makeRandom(DISTRICT_SEED);
  return {
    contractors: () =>
      Array.from({ length: CONTRACTORS }, (_, i) => ({
        companyName: `Contractor ${String(i + 1).padStart(3, '0')} Constructions`,
        businessType: pick(random, ['Construction', 'Manufacturing', 'Logistics', 'Hospitality', 'Maintenance']),
        contactDetails: `contractor${i + 1}@example.com`,
        operationalLocation: pick(random, CITIES),
      })),
    job: (contractorIds, now) => {
      const job = makeJob(random, contractorIds, now);
      return { ...job, districtCode: pickDistrict(districtRandom, job.location) };
    },
  };
};

const main = async () => {
  // The benchmark is about indexes, so none are built here: only the _id index exists after seeding.
  process.env.MONGOOSE_AUTO_INDEX ??= 'false';

  const uri = process.env.MONGODB_URI;
  const jobCount = parseSeedCount(process.env.SEED_JOBS, { scriptName: SCRIPT });

  // Checks that need only the URI and the environment run before connecting.
  assertSeedAllowed(uri, { scriptName: SCRIPT });

  await connectDatabase(uri);
  try {
    // Then the counts: refuse to add to, or overwrite, anything that is already there.
    assertSeedAllowed(uri, {
      scriptName: SCRIPT,
      existingJobs: await Job.collection.countDocuments({}),
      existingContractors: await Contractor.collection.countDocuments({}),
    });

    const seeder = createSeeder();
    const started = performance.now();

    const contractors = await Contractor.insertMany(seeder.contractors());
    const contractorIds = contractors.map((contractor) => contractor._id);
    console.log(`Inserted ${contractors.length} contractors`);

    const now = Date.now();
    let inserted = 0;
    for (let start = 0; start < jobCount; start += BATCH_SIZE) {
      const size = Math.min(BATCH_SIZE, jobCount - start);
      const batch = Array.from({ length: size }, () => seeder.job(contractorIds, now));
      await Job.insertMany(batch);
      inserted += size;
      console.log(`  jobs: ${inserted} / ${jobCount}`);
    }

    const seconds = ((performance.now() - started) / 1000).toFixed(1);
    const open = await Job.collection.countDocuments({ status: 'open' });
    console.log(`Done in ${seconds} s: ${contractors.length} contractors, ${inserted} jobs (${open} open, ${inserted - open} closed).`);
    console.log(`Job indexes now: ${(await Job.collection.indexes()).map((index) => index.name).join(', ')}`);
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
