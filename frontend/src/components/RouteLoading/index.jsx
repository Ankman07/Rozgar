// Shown while a page that loads on demand is being fetched. Small and plain on purpose: it has to render on the
// slowest phone, and it is the only thing there is to look at until the page's code arrives.
const RouteLoading = () => (
  <p role="status" style={{ padding: '2rem' }}>
    Loading...
  </p>
);

export default RouteLoading;
