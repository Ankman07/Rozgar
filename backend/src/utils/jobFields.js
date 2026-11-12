// How job data is normalized. The model, the validation schemas and the search filters all use these same
// functions, so a value that is stored and a value that is searched for always look the same.

export const MAX_SKILLS = 15;
export const MAX_SKILL_LENGTH = 40;

const collapse = (value) => String(value).trim().replace(/\s+/g, ' ').toLowerCase();

// "  Welding " -> "welding". Used for every skill, stored or searched.
export const normalizeSkill = collapse;

// Trims, lowercases and de-duplicates a list of skills and drops empty ones. Anything that is not an array is
// returned untouched, so Mongoose still reports a proper type error for it.
export const normalizeSkills = (skills) => {
  if (!Array.isArray(skills)) return skills;
  return [...new Set(skills.filter((skill) => skill !== null && skill !== undefined).map(normalizeSkill).filter(Boolean))];
};

// "  Pune " -> "pune". Stored as `locationKey` and used for exact-match filtering, so there is no need for a
// case-insensitive regular expression (which cannot use a normal index).
export const normalizeLocation = collapse;
