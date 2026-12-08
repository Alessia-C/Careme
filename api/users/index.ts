// Serves /api/users itself, which [...path].ts never matches. The other files
// start with _ and are bundled into these two functions.
export { default } from './_app.js';
