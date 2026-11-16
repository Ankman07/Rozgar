import { Router } from 'express';
import { login, me, register } from '../controllers/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { requireTurnstile } from '../middleware/requireTurnstile.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validation/schemas.js';

// Mounted at /api/auth. Register and login are public; /me needs a valid token.
// `limiters` and `verifyTurnstile` are handed in by createApp (see app.js), so a test can pass small limits and
// a fake verifier through the same door production uses.
const createAuthRouter = ({ limiters, verifyTurnstile }) => {
  const authRouter = Router();

  // Cheap checks before expensive ones. Before this router ran, the general limiter (app.js) and the JSON parser ran.
  //   1. validate        malformed input is refused here, for free (no Cloudflare call, no hashing)
  //   2. limiters        strict limits; the failed-login limit needs the validated email. A request that fails
  //                      the captcha below still counts, because the limiter ran first
  //   3. requireTurnstile  a network call to Cloudflare, so only for requests that got this far
  //   4. handler         bcrypt and the database, so only for requests that passed everything above
  authRouter.post('/register', validate(registerSchema), limiters.register, requireTurnstile('register', { verify: verifyTurnstile }), register);
  authRouter.post('/login', validate(loginSchema), limiters.loginIp, limiters.loginFailed, requireTurnstile('login', { verify: verifyTurnstile }), login);
  authRouter.get('/me', requireAuth, me);

  return authRouter;
};

export default createAuthRouter;
