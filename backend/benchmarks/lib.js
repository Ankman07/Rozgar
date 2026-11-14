// Pure helpers for the job-list benchmark (benchmarks/jobsList.js): the query mix, the skewed picker, and the
// statistics. No network and no database, so they can be unit-tested and the run can be repeated exactly.

// A small seeded pseudo-random generator (mulberry32), so the same seed gives the same request sequence.
export const makeRandom = (seed) => {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = state;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
};

// The 40 query shapes, in order of popularity (the first is the most requested). They use words, cities and
// skills that exist in the seeded data (see src/scripts/seedJobs.js). Deep pages and rare searches sit at the
// end: they are the long tail.
export const SHAPES = [
  '/api/jobs', // the unfiltered list: by far the most visited
  '/api/jobs?q=plumber',
  '/api/jobs?q=welder',
  '/api/jobs?location=pune',
  '/api/jobs?location=mumbai',
  '/api/jobs?skill=welding',
  '/api/jobs?q=electrician',
  '/api/jobs?location=delhi',
  '/api/jobs?q=welder&location=pune',
  '/api/jobs?q=mason',
  '/api/jobs?skill=masonry',
  '/api/jobs?location=nagpur',
  '/api/jobs?q=carpenter',
  '/api/jobs?page=2',
  '/api/jobs?q=driver',
  '/api/jobs?location=chennai',
  '/api/jobs?skill=plumbing',
  '/api/jobs?q=plumber&location=mumbai',
  '/api/jobs?period=day&minPay=600',
  '/api/jobs?q=painter',
  '/api/jobs?location=kolkata',
  '/api/jobs?q=cook',
  '/api/jobs?location=delhi&skill=welding',
  '/api/jobs?skill=carpentry',
  '/api/jobs?period=month&minPay=15000',
  '/api/jobs?q=arc+welder',
  '/api/jobs?location=jaipur',
  '/api/jobs?period=day&sort=payHigh',
  '/api/jobs?q=welding',
  '/api/jobs?location=surat',
  '/api/jobs?skill=cooking',
  '/api/jobs?q=driver&period=day&minPay=700',
  '/api/jobs?skill=welding&skill=masonry',
  '/api/jobs?period=day&minPay=900&maxPay=1200',
  '/api/jobs?q=cook&location=nagpur&limit=10',
  '/api/jobs?period=month&sort=payHigh',
  '/api/jobs?period=month&maxPay=20000',
  '/api/jobs?page=50',
  '/api/jobs?page=200',
  '/api/jobs?page=500',
];

// Zipf-like weights: the shape at rank i (from 0) gets weight 1 / (i + 1). The first shape gets about a fifth of
// the requests and the last ones about half a percent each.
export const shapeWeights = (count = SHAPES.length) => {
  const raw = Array.from({ length: count }, (_, i) => 1 / (i + 1));
  const total = raw.reduce((a, b) => a + b, 0);
  return raw.map((weight) => weight / total);
};

// Returns a function that draws one shape path at random, following the weights.
export const makePicker = (seed, shapes = SHAPES) => {
  const random = makeRandom(seed);
  const cumulative = [];
  let running = 0;
  for (const weight of shapeWeights(shapes.length)) {
    running += weight;
    cumulative.push(running);
  }
  return () => {
    const x = random() * running;
    const index = cumulative.findIndex((edge) => x < edge);
    return shapes[index === -1 ? shapes.length - 1 : index];
  };
};

// The p-th percentile (0 to 100) of an array of numbers, by the nearest-rank method. null for an empty array.
export const percentile = (numbers, p) => {
  if (numbers.length === 0) return null;
  const sorted = Float64Array.from(numbers).sort();
  const rank = Math.max(1, Math.ceil((p / 100) * sorted.length));
  return sorted[rank - 1];
};

export const median = (numbers) => {
  if (numbers.length === 0) return null;
  const sorted = [...numbers].sort((a, b) => a - b);
  const middle = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[middle] : (sorted[middle - 1] + sorted[middle]) / 2;
};

// The median of each numeric field over several runs.
export const medianOfRuns = (runs) => {
  const result = {};
  for (const key of Object.keys(runs[0] ?? {})) {
    if (runs.every((run) => typeof run[key] === 'number')) result[key] = median(runs.map((run) => run[key]));
  }
  return result;
};

// hits / (hits + misses). Requests marked BYPASS (no cache available) are left out. null if nothing was cached.
export const hitRatio = ({ hit = 0, miss = 0 }) => (hit + miss === 0 ? null : hit / (hit + miss));
