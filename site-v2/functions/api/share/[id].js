// /api/share/<id>: the stored snapshot of a shared /pergunte/ answer. Logic in backend/share.mjs.
import { getShare } from '../../../backend/share.mjs';
export const onRequest = ctx => getShare(ctx.request, ctx.env, ctx.params.id, ctx);
