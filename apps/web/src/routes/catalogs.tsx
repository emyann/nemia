import { createFileRoute } from '@tanstack/react-router';
import { CatalogsPage } from '@/components/library/CatalogsPage';
import { LibraryReading } from '@/components/library/LibraryReading';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { catalogsQuery } from '@/lib/api/catalogs';

/** The Library's Catalogs, at /catalogs: the repositories the store reads for items, each with its trust label (`CatalogsPage`). */
export const Route = createFileRoute('/catalogs')({
  loader: ({ context }) => context.queryClient.ensureQueryData(catalogsQuery),
  component: () => <CatalogsPage />,
  pendingComponent: LibraryReading,
  errorComponent: ({ error }) => <ReadTrouble what="the catalogs" error={error} />,
});
