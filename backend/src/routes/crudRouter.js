import { Router } from 'express';
import crudController from '../controllers/crud.js';

// Maps HTTP verbs + URLs onto the CRUD handlers for one Mongoose model.
// `options` is passed to crudController (for example { populate }).
const crudRouter = (Model, options) => {
  const { list, getOne, create, update, remove } = crudController(Model, options);
  const router = Router();

  router.get('/', list); //          Read   (all)
  router.get('/:id', getOne); //     Read   (one)
  router.post('/', create); //       Create
  router.patch('/:id', update); //   Update (partial)
  router.delete('/:id', remove); //  Delete

  return router;
};

export default crudRouter;
