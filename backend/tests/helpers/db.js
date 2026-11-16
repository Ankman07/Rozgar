import mongoose from 'mongoose';
import { assertSafeToRun } from '../../src/utils/safety.js';

// Empties every collection (the indexes stay). It goes through the project's own guard first, so a wrong
// connection string can never make a test wipe real data: the guard refuses a remote host, a database name that
// does not end in _dev or _test, and a missing ALLOW_DESTRUCTIVE_SCRIPTS flag (which only the test setup sets).
export const clearDatabase = async () => {
  assertSafeToRun(process.env.TEST_MONGO_URI, { scriptName: 'tests: clearDatabase' });
  // The guard checks the address we were given. This checks what we are actually connected to.
  if (mongoose.connection.name !== 'rozgar_test') {
    throw new Error(`Refusing to clear "${mongoose.connection.name}": the tests may only clear the database named rozgar_test.`);
  }
  await Promise.all(Object.values(mongoose.connection.collections).map((collection) => collection.deleteMany({})));
};
