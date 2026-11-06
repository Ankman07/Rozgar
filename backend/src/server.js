import mongoose from 'mongoose';
import app from './app.js';

// MONGODB_URI and PORT come from .env (loaded by `node --env-file=.env`, see package.json).
const { MONGODB_URI, PORT = 5000 } = process.env;

if (!MONGODB_URI) {
  console.error('MONGODB_URI is not set. Copy .env.example to .env and fill it in.');
  process.exit(1);
}

await mongoose.connect(MONGODB_URI);
console.log('Connected to MongoDB');

app.listen(PORT, () => console.log(`API listening on http://localhost:${PORT}`));
