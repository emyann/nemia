import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { BLOCK_KINDS, BlocksPage, type BlocksView } from '@/components/library/BlocksPage';
import { LibraryReading } from '@/components/library/LibraryReading';
import { catalogsQuery } from '../lib/api/catalogs.ts';
import { libraryQuery } from '../lib/api/storeLibrary.ts';
import { filterOf } from '../lib/listFilter';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/** What the address keeps of the Blocks tab: the text, the kind and the source (`?q=&kind=&source=`), each absent for All. */
const searchOf = (search: Record<string, unknown>) => {
  const kind = BLOCK_KINDS.find((one) => one === search.kind);
  const source = typeof search.source === 'string' && /^(library|builtin|@.+)$/.test(search.source) ? search.source : undefined;
  return { ...filterOf(search), ...(kind === undefined ? {} : { kind }), ...(source === undefined ? {} : { source }) };
};

export const Route = createFileRoute('/library')({
  validateSearch: searchOf,
  loader: ({ context }) =>
    Promise.all([context.queryClient.ensureQueryData(libraryQuery()), context.queryClient.ensureQueryData(catalogsQuery)]),
  component: Page,
  pendingComponent: LibraryReading,
  errorComponent: ({ error }) => <ReadTrouble what="the library" error={error} />,
});

/** The Blocks tab, read off its address; its filters are written to it as a person chooses them. */
function Page() {
  const { q, kind, source } = Route.useSearch();
  const navigate = useNavigate({ from: Route.fullPath });
  const view: BlocksView = { kind, source: source as BlocksView['source'] };
  return (
    <BlocksPage
      query={q ?? ''}
      onQuery={(query) =>
        void navigate({ search: (prev) => ({ ...prev, q: query || undefined }), hash: true, replace: true, resetScroll: false })
      }
      view={view}
      onView={(next) =>
        void navigate({
          search: (prev) => ({ ...prev, kind: next.kind, source: next.source }),
          hash: true,
          replace: true,
          resetScroll: false,
        })
      }
    />
  );
}
