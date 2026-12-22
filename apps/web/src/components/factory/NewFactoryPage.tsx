import { useSuspenseQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { templatesQuery } from '@/lib/api/templates';
import { FactoryForm } from './FactoryForm';

/**
 * The New factory page, at `/new-factory`, which the sidebar's + and the Library's links open: the form that creates a factory, on the
 * template the address asks (`asked`); once made, the new factory's second step, its first folder, since a run needs one. The frame's
 * head names the page.
 */
export function NewFactoryPage({ asked }: { asked?: string }) {
  const navigate = useNavigate();
  const { data: templates } = useSuspenseQuery(templatesQuery);
  return (
    <article data-new-factory>
      <FactoryForm
        templates={templates}
        asked={asked}
        startsOnName
        onMade={(factory) => void navigate({ to: '/factories/$factory/first-folder', params: { factory } })}
      />
    </article>
  );
}
