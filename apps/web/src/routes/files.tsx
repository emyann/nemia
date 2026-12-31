import { createFileRoute } from '@tanstack/react-router';
import { FilesPage } from '@/components/files/FilesPage';
import { filesSearch } from '@/lib/files';

/** The files the steps of every run left, whether or not their run is still there, its filters in its search. */
export const Route = createFileRoute('/files')({
  staticData: { frame: 'wide' },
  validateSearch: filesSearch,
  component: Page,
});

/** The Files page, read off its address; a filter is written in the address's place, the open bar and the file viewed kept. */
function Page() {
  const search = Route.useSearch();
  const navigate = Route.useNavigate();
  return (
    <FilesPage
      search={search}
      onMove={(to) => void navigate({ search: (prev) => ({ ...prev, ...to }), replace: true, resetScroll: false })}
    />
  );
}
