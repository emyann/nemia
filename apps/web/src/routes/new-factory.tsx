import { createFileRoute } from '@tanstack/react-router';
import { NewFactoryPage } from '@/components/factory/NewFactoryPage';
import { ReadTrouble } from '@/components/look';
import { catalogsQuery } from '@/lib/api/catalogs';
import { templatesQuery } from '@/lib/api/templates';

/** The search of the page: the template the form starts on (`?template=`), none for its own choice. */
type NewFactorySearch = { template?: string };

/**
 * The New factory page, at /new-factory: the form that creates a factory (`NewFactoryPage`), a template's page of the Library naming its
 * template in the address, and a catalog's page one it lists, as `<name>@<catalog>`. Not under /factories, where `new` would read as a
 * factory's name. Its loader reads the templates and the catalogs.
 */
export const Route = createFileRoute('/new-factory')({
  staticData: { frame: 'reading' },
  validateSearch: ({ template }: Record<string, unknown>) =>
    (typeof template === 'string' && template !== '' ? { template } : {}) satisfies NewFactorySearch as NewFactorySearch,
  loader: ({ context: { queryClient } }) =>
    Promise.all([queryClient.ensureQueryData(templatesQuery), queryClient.ensureQueryData(catalogsQuery)]),
  component: Page,
  errorComponent: ({ error }) => <ReadTrouble what="the templates and catalogs" error={error} className="p-4" />,
});

/** The form, on the template the address asks. */
function Page() {
  const { template } = Route.useSearch();
  return <NewFactoryPage asked={template} />;
}
