# Scripts

Every script that deletes, seeds or overwrites data must:

1. Import `assertSafeToRun` and call it before connecting to the database.
2. Wrap its work in `if (isMainModule(import.meta.url))`, so importing the file does nothing.
3. Never be added to the default `npm start` or `npm run dev` flow.

`assertSafeToRun` refuses unless `ALLOW_DESTRUCTIVE_SCRIPTS=true` is set, and the URI is a plain `mongodb://` URI
on `localhost`, `127.0.0.1` or `::1` whose database name ends with `_dev` or `_test`.

Template (copy it, do not run it from here):

```js
import mongoose from 'mongoose';
import { assertSafeToRun, isMainModule } from '../utils/safety.js';

const run = async () => {
  const uri = process.env.MONGODB_URI;
  assertSafeToRun(uri, { scriptName: 'example-script' }); // before connecting
  await mongoose.connect(uri);
  try {
    // ...the destructive work goes here...
  } finally {
    await mongoose.disconnect();
  }
};

if (isMainModule(import.meta.url)) {
  run().catch((err) => {
    console.error(err.message);
    process.exit(1);
  });
}
```

Run a script by hand, for example:

```
ALLOW_DESTRUCTIVE_SCRIPTS=true node --env-file=.env src/scripts/example-script.js
```
