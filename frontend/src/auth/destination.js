import { homeFor } from './AuthContext';

// The protected pages and who may open them (the same rules as Routers). A Map, so that a made-up path such as
// "/constructor" cannot match something inherited from a plain object.
const PAGES = new Map([
  ['/dashboard', ['laborer', 'contractor']],
  ['/notifications', ['laborer', 'contractor', 'admin']],
  ['/admin', ['admin']],
]);

// Where to go after logging in. `from` comes from router state, so it is treated as untrusted: only an exact page
// from the list above is followed, which rules out other sites ("//evil.example") without parsing URLs.
export const destinationFor = (from, role) => {
  const page = typeof from === 'string' ? from.split(/[?#]/)[0] : '';
  return PAGES.get(page)?.includes(role) ? from : homeFor(role);
};
