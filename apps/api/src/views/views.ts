/**
 * The views group's handlers (`objects`' `ViewsGroup`): `GET /api/view-catalog`, the parts a view is written with and the shapes an output
 * schema may name, as the package says them (`viewCatalog`), which reads neither the request nor the store and which `system:discovery`
 * grants to every caller; and `POST /api/view-previews`, a view filled before any run (`viewPreviewed`), which writes nothing and which
 * whoever may write definitions holds (`edit`, `admin`).
 */
import { viewCatalog, viewPreviewed } from 'agent-orchestrator';
import { Api } from 'objects';
import { readsBounded } from '../objects/answer-bound.ts';
import { answered } from '../objects/refused.ts';

export const viewsHandlers = readsBounded(Api, 'views', (handlers) =>
  handlers.handle('catalog', () => answered(async () => viewCatalog())).handle('preview', ({ payload }) => viewPreviewed(payload)),
);
