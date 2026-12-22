import { createFileRoute } from '@tanstack/react-router';
import { NewFactoryPage } from '@/components/factory/NewFactoryPage';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { templatesQuery } from '@/lib/api/templates';

/** The search of the page: the template the form starts on (`?template=`), none for its own choice. */
type NewFactorySearch = { template?: string };

/**
 * The New factory page, at /new-factory: the form that creates a factory (`NewFactoryPage`), a template's page of the Library naming its
 * template in the address. Not under /factories, where `new` would read as a factory's name. Its loader reads the templates.
 */
export const Route = createFileRoute('/new-factory')({
  staticData: { frame: 'reading' },
  validateSearch: ({ template }: Record<string, unknown>) =>
    (typeof template === 'string' && template !== '' ? { template } : {}) satisfies NewFactorySearch as NewFactorySearch,
  loader: ({ context }) => context.queryClient.ensureQueryData(templatesQuery),
  component: Page,
  errorComponent: ({ error }) => <ReadTrouble what="the templates" error={error} className="p-4" />,
});

/** The form, on the template the address asks. */
function Page() {
  const { template } = Route.useSearch();
  return <NewFactoryPage asked={template} />;
}
