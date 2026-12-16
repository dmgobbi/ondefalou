// GET /api/search: hybrid search on the server (Vectorize + D1 FTS5). Logic in backend/core.mjs (edge-cached per normalized query).
import { search } from '../../backend/core.mjs';
export const onRequestGet = ctx => search(ctx.request, ctx.env, ctx);
