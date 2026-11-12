export const DEFAULT_LIMIT = 20;
export const MAX_LIMIT = 50;
export const MAX_PAGE = 1_000_000;

// Turns ?page and ?limit into numbers MongoDB can use. Pure: no database, so it can be unit-tested.
// Bad or missing values fall back to safe ones instead of throwing, because the zod schema has already
// answered 400 for bad input at the API; this is the second line of defence for any other caller.
export const parsePagination = (params = {}) => {
  const toInt = (value) => (typeof value === 'number' || typeof value === 'string' ? Number.parseInt(value, 10) : Number.NaN);

  const rawPage = toInt(params.page);
  const rawLimit = toInt(params.limit);

  const page = Number.isNaN(rawPage) ? 1 : Math.min(Math.max(rawPage, 1), MAX_PAGE);
  const limit = Number.isNaN(rawLimit) ? DEFAULT_LIMIT : Math.min(Math.max(rawLimit, 1), MAX_LIMIT);

  // skip makes MongoDB walk past (page - 1) * limit entries, so deep pages cost more.
  return { page, limit, skip: (page - 1) * limit };
};

// The envelope the list endpoints return. An out-of-range page is not an error: data is simply empty.
export const pageEnvelope = (data, total, { page, limit }) => ({
  data,
  page,
  limit,
  total,
  totalPages: Math.ceil(total / limit),
});
