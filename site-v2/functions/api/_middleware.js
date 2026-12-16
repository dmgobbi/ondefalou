// Runs before every /api/* route: turns an unexpected error into a JSON 500 instead of a Cloudflare error page,
// so the site's search falls back to the on-device model cleanly.
import { json } from '../../backend/core.mjs';
export const onRequest = async ({ next }) => {
  try { return await next(); }
  catch (e) { return json({ error: 'internal error' }, 500); }
};
