import { createApp } from '../_lib/app.js';
import { accountRouter } from './_router.js';

export default createApp({
  prefix: '/api/account',
  router: accountRouter,
  bodyLimit: '10kb',
});
