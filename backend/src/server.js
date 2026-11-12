import app from './app.js';
import { connectDatabase } from './config/db.js';

// MONGODB_URI, PORT and JWT_SECRET come from .env (loaded by `node --env-file=.env`, see package.json).
const { MONGODB_URI, PORT = 5000, JWT_SECRET } = process.env;

if (!MONGODB_URI) {
  console.error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

// A short or missing secret would make login tokens easy to forge, so refuse to start instead.
if (!JWT_SECRET || JWT_SECRET.length < 32) {
  console.error('JWT_SECRET is missing or shorter than 32 characters. See .env.example for how to generate one.');
  process.exit(1);
}

await connectDatabase(MONGODB_URI);
console.log('Connected to MongoDB');

app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
