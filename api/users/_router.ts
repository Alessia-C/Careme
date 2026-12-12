import { Router } from 'express';
import { withMethods } from '../_lib/http.js';
import create from './_routes/create.js';
import detail from './_routes/detail.js';
import list from './_routes/list.js';
import remove from './_routes/remove.js';
import update from './_routes/update.js';

// router.all and not router.get/post/put: a wrong method gets 405 from
// withMethods instead of the 404 of Express. Case sensitive: a Router does not
// inherit the app's setting.
export const usersRouter = Router({ caseSensitive: true });

// GET /api/users and POST /api/users
usersRouter.all('/', withMethods({ GET: list, POST: create }));
// GET, PUT and DELETE /api/users/:id
usersRouter.all(
  '/:id',
  withMethods({ GET: detail, PUT: update, DELETE: remove }),
);
