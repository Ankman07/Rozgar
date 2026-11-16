import { MongoMemoryServer } from 'mongodb-memory-server';

// The MongoDB version the integration tests run against: a 7.0.x release, to match the `mongo:7` image used for
// development. Pinned so a test run does not change when MongoDB publishes a new release. The binary is downloaded
// once into node_modules/.cache/mongodb-memory-server (the default location), which is what CI caches.
export const MONGODB_VERSION = '7.0.45';

let server;

// Runs once per `vitest run`, before the first integration test file. Starts a real mongod in memory, so unique
// indexes, text search, populate, cascade hooks and duplicate-key errors behave as they do in production.
// Nothing here can touch a development database: the server is new, local and empty, and it dies with the run.
export default async function setup() {
  server = await MongoMemoryServer.create({
    binary: { version: MONGODB_VERSION },
    instance: { dbName: 'rozgar_test' },
  });
  // The tests read the address from here. It is set in this process before the test workers start, so they inherit it.
  process.env.TEST_MONGO_URI = `${server.getUri()}rozgar_test`;

  return async function teardown() {
    await server?.stop();
  };
}
