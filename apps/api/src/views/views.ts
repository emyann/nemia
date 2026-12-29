/**
 * The views group's handler (`objects`' `ViewsGroup`): `GET /api/view-catalog`, the parts a view is written with and the shapes an output
 * schema may name, as the package says them (`viewCatalog`). It reads neither the request nor the store, and `system:discovery` grants it
 * to every caller.
 */
import { viewCatalog } from 'agent-orchestrator';
import { Api } from 'objects';
import { readsBounded } from '../objects/answer-bound.ts';
import { answered } from '../objects/refused.ts';

export const viewsHandlers = readsBounded(Api, 'views', (handlers) =>
  handlers.handle('catalog', () => answered(async () => viewCatalog())),
);
