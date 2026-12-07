import { Router } from 'express';
import list from './_routes/list.js';

// router.all and not router.get: a wrong method gets 405 from withMethod
// instead of the 404 of Express. Case sensitive: a Router does not inherit the
// app's setting.
export const usersRouter = Router({ caseSensitive: true });

// GET /api/users
usersRouter.all('/', list);
