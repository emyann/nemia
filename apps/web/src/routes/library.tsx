import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { BlocksPage, type BlocksView } from '@/components/library/BlocksPage';
import { BLOCK_KINDS } from '@/lib/blocks';
import { LibraryReading } from '@/components/library/LibraryReading';
import { catalogsQuery } from '../lib/api/catalogs.ts';
import { libraryQuery } from '../lib/api/storeLibrary.ts';
import { filterOf } from '../lib/listFilter';
import { ReadTrouble } from '@/components/look';

/**
 * What the address keeps of the Blocks tab: the text, the kind and the source (`?q=&kind=&source=`), each absent for All; and whether the
 * box that adds a skill is open (`?add=skill`), with the source it is filled with (`&from=`), so another page links straight to it. A
 * source from the address is only typed there, never looked up until the person asks.
 */
const searchOf = (search: Record<string, unknown>) => {
  const kind = BLOCK_KINDS.find((one) => one === search.kind);
  const source = typeof search.source === 'string' && /^(library|builtin|@.+)$/.test(search.source) ? search.source : undefined;
  const add = search.add === 'skill' ? ('skill' as const) : undefined;
  const from = add !== undefined && typeof search.from === 'string' && search.from !== '' ? search.from : undefined;
  return {
    ...filterOf(search),
    ...(kind === undefined ? {} : { kind }),
    ...(source === undefined ? {} : { source }),
    ...(add === undefined ? {} : { add }),
    ...(from === undefined ? {} : { from }),
  };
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
  const { q, kind, source, add, from } = Route.useSearch();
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
      addSkill={add === 'skill'}
      link={from}
      onAddSkill={(open) =>
        void navigate({
          search: ({ add: _, from: __, ...prev }) => (open ? { ...prev, add: 'skill' as const } : prev),
          hash: true,
          replace: true,
          resetScroll: false,
        })
      }
    />
  );
}
