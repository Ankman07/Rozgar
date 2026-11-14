import { test } from 'node:test';
import assert from 'node:assert/strict';
import mongoose from 'mongoose';
import { registerCacheInvalidation } from './invalidate.js';

// Builds a schema with the hooks registered against a fake cache, so no database or Redis is needed.
const setup = (options) => {
  let bumps = 0;
  const cache = {
    async incrVersion() {
      bumps += 1;
      return bumps;
    },
  };
  const schema = new mongoose.Schema({ name: String });
  registerCacheInvalidation(schema, { cache, ...options });
  return { schema, bumps: () => bumps };
};

// Runs the "after" hooks Mongoose would run for an operation, and waits until they have all finished
// (the hook runner is callback-based, so it is wrapped in a promise).
const runPost = (schema, name, context = {}, args = [{}]) =>
  new Promise((resolve, reject) => {
    schema.s.hooks.execPost(name, context, args, {}, (err) => (err ? reject(err) : resolve()));
  });

const runPre = (schema, name, context) =>
  new Promise((resolve, reject) => {
    schema.s.hooks.execPre(name, context, [], (err) => (err ? reject(err) : resolve()));
  });

test('a job-style schema listens to every write path', () => {
  const { schema } = setup({ insertMany: true, bulkWrite: true });
  for (const name of ['save', 'insertMany', 'bulkWrite', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'replaceOne', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany']) {
    assert.equal(schema.s.hooks.hasHooks(name), true, `no hook for ${name}`);
  }
});

test('each write event moves the cache to a new version', async () => {
  const { schema, bumps } = setup({ insertMany: true, bulkWrite: true });
  const events = ['save', 'insertMany', 'bulkWrite', 'findOneAndUpdate', 'findOneAndDelete', 'findOneAndReplace', 'replaceOne', 'updateOne', 'updateMany', 'deleteOne', 'deleteMany'];
  for (const name of events) {
    const before = bumps();
    await runPost(schema, name, { $locals: {} }, [{ $locals: {} }]);
    assert.equal(bumps(), before + 1, `${name} did not bump the version`);
  }
});

test('a schema without insertMany or bulkWrite does not listen to those', () => {
  const { schema } = setup();
  assert.equal(schema.s.hooks.hasHooks('insertMany'), false);
  assert.equal(schema.s.hooks.hasHooks('bulkWrite'), false);
});

test('ignoreNew: the first save of a document does not bump, a later save does', async () => {
  const { schema, bumps } = setup({ ignoreNew: true });

  const created = { isNew: true, $locals: {} };
  await runPre(schema, 'save', created);
  await runPost(schema, 'save', created, [created]);
  assert.equal(bumps(), 0);

  const updated = { isNew: false, $locals: {} };
  await runPre(schema, 'save', updated);
  await runPost(schema, 'save', updated, [updated]);
  assert.equal(bumps(), 1);
});

test('ignoreNew does not stop updates and deletes from bumping', async () => {
  const { schema, bumps } = setup({ ignoreNew: true });
  await runPost(schema, 'findOneAndUpdate');
  await runPost(schema, 'findOneAndDelete');
  await runPost(schema, 'deleteMany');
  assert.equal(bumps(), 3);
});

test('a bump that fails never fails the write', async () => {
  const schema = new mongoose.Schema({ name: String });
  registerCacheInvalidation(schema, {
    cache: {
      async incrVersion() {
        throw new Error('redis exploded');
      },
    },
  });
  await assert.doesNotReject(() => runPost(schema, 'findOneAndUpdate'));
  await assert.doesNotReject(() => runPost(schema, 'save', { $locals: {} }, [{ $locals: {} }]));
});
