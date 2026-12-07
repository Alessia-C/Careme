import { createApp } from '../_lib/app.js';
import { productsRouter } from './_router.js';

export default createApp({
  prefix: '/api/products',
  router: productsRouter,
  bodyLimit: '10kb',
});
