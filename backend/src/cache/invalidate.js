import { cache as defaultCache } from './index.js';

// Hooks that move the job-list cache to a new version after a write, so the next list request is a fresh one.
// They live on the models (not in each controller) so EVERY write path is covered, including the cascade deletes
// that run inside other hooks and any code added later.
//
// A bump never throws and never waits for long: cache.incrVersion() resolves even when Redis is unreachable
// (the call fails at once, because the client's offline queue is off, and is bounded by a 100 ms timeout).
// If Redis is down the bump is simply missed, and the cached lists expire by TTL: stale for at most one TTL.
// The hook runs AFTER the database write, and cache keys carry the version that was current BEFORE the read
// began, so a read that raced with the write can only fill an entry under the old version, which nobody reads.

// Query methods: Model.findByIdAndUpdate, findByIdAndDelete, updateMany, deleteMany and so on.
const QUERY_EVENTS = ['findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'replaceOne', 'updateMany', 'deleteMany'];
// These exist both as query methods (Model.deleteOne) and on documents (doc.deleteOne()).
const QUERY_AND_DOCUMENT_EVENTS = ['updateOne', 'deleteOne'];

// `events` picks what to listen to: 'save' (create or update through doc.save()), 'insertMany', 'bulkWrite',
// and the query events above. With `ignoreNew: true`, a document being created for the first time does not bump
// (a brand-new contractor has no jobs, so nothing cached can be wrong).
export const registerCacheInvalidation = (schema, { cache = defaultCache, save = true, ignoreNew = false, insertMany = false, bulkWrite = false } = {}) => {
  const bump = async () => {
    try {
      await cache.incrVersion();
    } catch {
      // incrVersion does not throw; this keeps a hook from ever failing a write if that changes.
    }
  };

  if (save) {
    if (ignoreNew) {
      schema.pre('save', function rememberIfNew() {
        this.$locals.cacheDocumentWasNew = this.isNew;
      });
      schema.post('save', async function bumpUnlessNew(doc) {
        if (!doc.$locals?.cacheDocumentWasNew) await bump();
      });
    } else {
      schema.post('save', bump);
    }
  }
  if (insertMany) schema.post('insertMany', bump);
  if (bulkWrite) schema.post('bulkWrite', bump);

  schema.post(QUERY_EVENTS, { query: true, document: false }, bump);
  schema.post(QUERY_AND_DOCUMENT_EVENTS, { query: true, document: true }, bump);
};
