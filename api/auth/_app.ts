import { createApp } from '../_lib/app.js';
import { authRouter } from './_router.js';

export default createApp({
  prefix: '/api/auth',
  router: authRouter,
  bodyLimit: '10kb',
});
