/** The catalog of views (`GET /api/view-catalog`), which the forms list beside a view's box and a schema's. */
import { queryOptions } from '@tanstack/react-query';
import { views } from './objects.ts';

/** Every part a view may be written with and every shape a schema may name. It changes with the package, so once a visit. */
export const viewCatalogQuery = queryOptions({ queryKey: ['view-catalog'], queryFn: () => views.catalog(), staleTime: Infinity });
