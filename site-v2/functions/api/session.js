// /api/session: GET reads, POST creates, PATCH saves prefs, DELETE erases everything. Logic in backend/core.mjs.
import { session } from '../../backend/core.mjs';
export const onRequest = ({ request, env }) => session(request, env);
