import { Router } from 'express';
import { login, me, register } from '../controllers/auth.js';
import { requireAuth } from '../middleware/auth.js';
import { limiters } from '../middleware/rateLimiters.js';
import { validate } from '../middleware/validate.js';
import { loginSchema, registerSchema } from '../validation/schemas.js';

// Mounted at /api/auth. Register and login are public; /me needs a valid token.
const authRouter = Router();

// The strict limits sit here, after the body has been parsed, because the failed-login limit needs the email.
authRouter.post('/register', limiters.register, validate(registerSchema), register);
authRouter.post('/login', limiters.loginIp, limiters.loginFailed, validate(loginSchema), login);
authRouter.get('/me', requireAuth, me);

export default authRouter;
