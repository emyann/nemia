/**
 * The objects the api serves through the `Api` of `objects`: the mount that hands every request under `/api/` no Hono route answered to
 * the `Api`'s one web handler (`mount`, serve.ts, mounted by app.ts), and its 404 (`noRoute`); the handlers of the run object and the
 * inbox's cards (`runs.ts`, `cards.ts`; the other groups' in their folders); every refusal as the `Api`'s error, at its class's
 * status (`refusedAs`, refused.ts); and what makes the small pictures of files (`SmallPictures`, served-as.ts).
 */
export { MOUNT } from './endpoints.ts';
export { mount, noRoute } from './serve.ts';
export { answeredWith, refusedAs } from './refused.ts';
export { SmallPictures } from './served-as.ts';
