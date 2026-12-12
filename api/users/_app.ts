import { createApp } from '../_lib/app.js';
import { usersRouter } from './_router.js';

export default createApp({
  prefix: '/api/users',
  router: usersRouter,
  bodyLimit: '1kb',
});
