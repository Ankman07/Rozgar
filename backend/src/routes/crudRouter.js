import { Router } from 'express';
import crudController from '../controllers/crud.js';

// Maps HTTP verbs + URLs onto the CRUD handlers for one Mongoose model.
//
// options (the controller options populate, writable and setOnCreate are passed through):
//   guards   { list, getOne, create, update, remove }: middleware to run before each handler, e.g.
//            [requireAuth, requireRole('contractor')]. No entry means the route is public.
//   disable  names of routes that must not exist, e.g. ['create'].
//   handlers replacements for single handlers, e.g. { list: searchJobs }, when one route needs more than the
//            generic version. The other routes keep the generic handlers.
const crudRouter = (Model, options = {}) => {
  const { guards = {}, disable = [], handlers: overrides = {}, ...controllerOptions } = options;
  const handlers = { ...crudController(Model, controllerOptions), ...overrides };
  const router = Router();

  // Fail at startup, not at the first request, if a writable route has no allowlist.
  for (const method of ['create', 'update']) {
    if (!disable.includes(method) && !controllerOptions.writable?.[method]) {
      throw new Error(`crudRouter(${Model.modelName}): options.writable.${method} is required (or disable '${method}')`);
    }
  }

  const route = (name, verb, path) => {
    if (!disable.includes(name)) router[verb](path, ...(guards[name] ?? []), handlers[name]);
  };

  route('list', 'get', '/'); //          Read   (all)
  route('getOne', 'get', '/:id'); //     Read   (one)
  route('create', 'post', '/'); //       Create
  route('update', 'patch', '/:id'); //   Update (partial)
  route('remove', 'delete', '/:id'); //  Delete

  return router;
};

export default crudRouter;
