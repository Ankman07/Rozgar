import { Router } from 'express';
import { login, me, register } from '../controllers/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { limiters } from '../middleware/rateLimiters.js';
import { requireTurnstile } from '../middleware/requireTurnstile.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validation/schemas.js';

// Mounted at /api/auth. Register and login are public; /me needs a valid token.
const authRouter = Router();

// Cheap checks before expensive ones. Before this router ran, the general limiter (app.js) and the JSON parser ran.
//   1. validate        malformed input is refused here, for free (no Cloudflare call, no hashing)
//   2. limiters        strict limits; the failed-login limit needs the validated email. A request that fails
//                      the captcha below still counts, because the limiter ran first
//   3. requireTurnstile  a network call to Cloudflare, so only for requests that got this far
//   4. handler         bcrypt and the database, so only for requests that passed everything above
authRouter.post('/register', validate(registerSchema), limiters.register, requireTurnstile('register'), register);
authRouter.post('/login', validate(loginSchema), limiters.loginIp, limiters.loginFailed, requireTurnstile('login'), login);
authRouter.get('/me', requireAuth, me);

export default authRouter;
