// The five CRUD handlers for any Mongoose model.
// Express 5 forwards errors thrown in async handlers to the error middleware,
// so there is no try/catch here (see middleware/errorHandler.js).

const crudController = (Model) => ({
  // GET /  -> 200 + array
  list: async (req, res) => {
    const docs = await Model.find().sort({ createdAt: -1 });
    res.json(docs);
  },

  // GET /:id -> 200 + document, or 404
  getOne: async (req, res) => {
    const doc = await Model.findById(req.params.id);
    if (!doc) return res.status(404).json({ error: `${Model.modelName} not found` });
    res.json(doc);
  },

  // POST / -> 201 + the created document. Fields not in the schema are dropped by Mongoose.
  create: async (req, res) => {
    const doc = await Model.create(req.body);
    res.status(201).json(doc);
  },

  // PATCH /:id -> 200 + the updated document, or 404.
  // `new: true` returns the document after the update; `runValidators` re-checks the schema rules.
  update: async (req, res) => {
    const doc = await Model.findByIdAndUpdate(req.params.id, req.body, { new: true, runValidators: true });
    if (!doc) return res.status(404).json({ error: `${Model.modelName} not found` });
    res.json(doc);
  },

  // DELETE /:id -> 204 with no body, or 404
  remove: async (req, res) => {
    const doc = await Model.findByIdAndDelete(req.params.id);
    if (!doc) return res.status(404).json({ error: `${Model.modelName} not found` });
    res.status(204).end();
  },
});

export default crudController;
