// /api/qa-cache: the shared answer cache of /pergunte/ (GET looks a question up, POST stores an answer). Logic in backend/qacache.mjs.
import { qaCache } from '../../backend/qacache.mjs';
export const onRequest = ctx => qaCache(ctx.request, ctx.env, ctx);
