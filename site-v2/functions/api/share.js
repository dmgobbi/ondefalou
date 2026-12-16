// /api/share: POST saves a read-only snapshot of a /pergunte/ answer and returns its short id. Logic in backend/share.mjs.
import { createShare } from '../../backend/share.mjs';
export const onRequest = ({ request, env }) => createShare(request, env);
