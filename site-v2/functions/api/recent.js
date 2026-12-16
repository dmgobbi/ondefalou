// /api/recent: the last 20 searches for the current session. Logic in backend/core.mjs.
import { recent } from '../../backend/core.mjs';
export const onRequest = ({ request, env }) => recent(request, env);
