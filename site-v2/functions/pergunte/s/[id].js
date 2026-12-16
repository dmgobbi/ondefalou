// /pergunte/s/<id>: a shared answer. Serves public/pergunte/s/index.html with this answer's title and preview tags
// (WhatsApp, X, Telegram) and the snapshot inlined. Logic in backend/share.mjs.
import { sharePage } from '../../../backend/share.mjs';
export const onRequest = ({ request, env, params }) => sharePage(request, env, params.id);
