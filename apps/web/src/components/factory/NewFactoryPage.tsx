import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { catalogsQuery } from '@/lib/api/catalogs';
import { templatesQuery } from '@/lib/api/templates';
import { catalogTemplates } from '@/lib/catalogTemplates';
import { FactoryForm } from './FactoryForm';

/**
 * The New factory page, at `/new-factory`, which the sidebar's + and the Library's links open: the form that creates a factory, on the
 * template the address asks (`asked`), offering the templates Nemia builds in and those the catalogs list; once made, the new factory's
 * second step, its first folder, since a run needs one. The frame's head names the page.
 */
export function NewFactoryPage({ asked }: { asked?: string }) {
  const navigate = useNavigate();
  const { data: templates } = useSuspenseQuery(templatesQuery);
  const { data: catalogs } = useSuspenseQuery(catalogsQuery);
  return (
    <article data-new-factory>
      <FactoryForm
        templates={templates}
        catalogs={catalogTemplates(catalogs)}
        asked={asked}
        startsOnName
        onMade={(factory) => void navigate({ to: '/factories/$factory/first-folder', params: { factory } })}
      />
    </article>
  );
}
