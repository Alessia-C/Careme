import { Router } from 'express';
import { withMethods } from '../_lib/http.js';
import create from './_routes/create.js';
import list from './_routes/list.js';

// router.all and not router.get/post: a wrong method gets 405 from withMethods
// instead of the 404 of Express. Case sensitive: a Router does not inherit the
// app's setting.
export const usersRouter = Router({ caseSensitive: true });

// GET /api/users and POST /api/users
usersRouter.all('/', withMethods({ GET: list, POST: create }));
