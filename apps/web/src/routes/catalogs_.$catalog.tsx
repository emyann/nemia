import { createFileRoute } from '@tanstack/react-router';
import { CatalogPage } from '@/components/library/CatalogPage';
import { LibraryReading } from '@/components/library/LibraryReading';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { catalogQuery } from '@/lib/api/catalogs';

/** One catalog, at /catalogs/$catalog: its source, its items and its trust label (`CatalogPage`). */
export const Route = createFileRoute('/catalogs_/$catalog')({
  loader: ({ context, params }) => context.queryClient.ensureQueryData(catalogQuery(params.catalog)),
  component: Page,
  pendingComponent: LibraryReading,
  errorComponent: ({ error }) => <ReadTrouble what="the catalog" error={error} />,
});

/** The catalog the address names. */
function Page() {
  const { catalog } = Route.useParams();
  return <CatalogPage name={catalog} />;
}
