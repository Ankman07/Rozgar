import { createApp } from '../../src/app.js';
import applicationRouter from '../../src/routes/applicationRouter.js';
import createAuthRouter from '../../src/routes/authRouter.js';
import { contractorRouter, jobRouter, laborerRouter } from '../../src/routes/resources.js';

// Every route the app really defines, as "METHOD /full/path", read from the Express routers themselves (not from a
// list kept by hand). Used to check that the route table and the test matrix cover every route.
const routesOf = (router, prefix) =>
  router.stack
    .filter((layer) => layer.route)
    .flatMap((layer) => Object.keys(layer.route.methods).map((method) => `${method.toUpperCase()} ${prefix}${layer.route.path === '/' ? '' : layer.route.path}`));

export const definedRoutes = () => {
  const passThrough = (req, res, next) => next();
  const limiters = { api: passThrough, register: passThrough, loginIp: passThrough, loginFailed: passThrough };
  const verifyTurnstile = async () => ({ ok: true });
  const app = createApp({ limiters, verifyTurnstile });

  const routes = [
    ...routesOf(laborerRouter, '/api/laborers'),
    ...routesOf(contractorRouter, '/api/contractors'),
    ...routesOf(jobRouter, '/api/jobs'),
    ...routesOf(applicationRouter, '/api'),
    ...routesOf(createAuthRouter({ limiters, verifyTurnstile }), '/api/auth'),
    ...routesOf(app.router, ''), // the routes defined directly on the app: health, and a contractor's job list
  ].sort();

  // How many routers the app mounts. A new router has to be added to the list above, and this number changed.
  const mountedRouters = app.router.stack.filter((layer) => layer.name === 'router').length;
  return { routes, mountedRouters };
};
