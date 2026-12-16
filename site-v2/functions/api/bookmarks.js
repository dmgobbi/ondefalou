// /api/bookmarks: saved moments for the current session. Logic in backend/core.mjs.
import { bookmarks } from '../../backend/core.mjs';
export const onRequest = ({ request, env }) => bookmarks(request, env);
