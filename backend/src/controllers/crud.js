import { pickWritable } from '../utils/pickWritable.js';

// The five CRUD handlers for any Mongoose model.
// Express 5 forwards errors thrown in async handlers to the error middleware,
// so there is no try/catch here (see middleware/errorHandler.js).
//
// options:
//   populate    replaces referenced ids with fields of the referenced document on reads,
//               e.g. { path: 'postedBy', select: 'companyName' }.
//   writable    { create: [...], update: [...] }: the only fields a client may set. Everything else in the
//               body is dropped, so a client cannot set fields it should not control (mass assignment).
//   setOnCreate (req) => ({ ... }): fields the server sets itself on create, e.g. the owner from the token.

const crudController = (Model, { populate, writable = {}, setOnCreate } = {}) => {
  // Adds populate to a query only when one was configured.
  const withPopulate = (query) => (populate ? query.populate(populate) : query);

  return {
    // GET /  -> 200 + array
    list: async (req, res) => {
      const docs = await withPopulate(Model.find().sort({ createdAt: -1 }));
      res.json(docs);
    },

    // GET /:id -> 200 + document, or 404
    getOne: async (req, res) => {
      const doc = await withPopulate(Model.findById(req.params.id));
      if (!doc) return res.status(404).json({ error: `${Model.modelName} not found` });
      res.json(doc);
    },

    // POST / -> 201 + the created document. Only writable fields come from the body; the server adds the rest.
    create: async (req, res) => {
      const doc = await Model.create({ ...pickWritable(req.body, writable.create), ...setOnCreate?.(req) });
      res.status(201).json(doc);
    },

    // PATCH /:id -> 200 + the updated document, or 404. Only writable fields are applied.
    // `new: true` returns the document after the update; `runValidators` re-checks the schema rules.
    update: async (req, res) => {
      const changes = pickWritable(req.body, writable.update);
      if (Object.keys(changes).length === 0) return res.status(400).json({ error: 'No updatable fields in the request' });

      const doc = await Model.findByIdAndUpdate(req.params.id, changes, { new: true, runValidators: true });
      if (!doc) return res.status(404).json({ error: `${Model.modelName} not found` });
      res.json(doc);
    },

    // DELETE /:id -> 204 with no body, or 404.
    // This goes through findOneAndDelete, which is what model delete hooks (cascades) listen to.
    remove: async (req, res) => {
      const doc = await Model.findByIdAndDelete(req.params.id);
      if (!doc) return res.status(404).json({ error: `${Model.modelName} not found` });
      res.status(204).end();
    },
  };
};

export default crudController;
