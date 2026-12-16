// POST /api/ask: the free mode of /pergunte/ (Cloudflare Workers AI, no key). Logic, limits and prompt in backend/ask.mjs.
import { askFree } from '../../backend/ask.mjs';
export const onRequest = ctx => askFree(ctx.request, ctx.env, ctx);
