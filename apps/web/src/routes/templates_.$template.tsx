import { createFileRoute } from '@tanstack/react-router';
import { TemplatePage } from '@/components/library/TemplatePage';
import { LibraryReading } from '@/components/library/LibraryReading';
import { ReadTrouble } from '@/components/look';
import { templateQuery } from '@/lib/api/templates';

/**
 * One template, a catalog's named `<name>@<catalog>`, at /templates/$template: what it is, its workflows and agents, the factories and
 * add-ons beside it (`TemplatePage`).
 */
export const Route = createFileRoute('/templates_/$template')({
  staticData: { frame: 'wide' },
  loader: ({ context, params }) => context.queryClient.ensureQueryData(templateQuery(params.template)),
  component: Page,
  pendingComponent: LibraryReading,
  errorComponent: ({ error }) => <ReadTrouble what="the template" error={error} />,
});

/** The template the address names. */
function Page() {
  const { template } = Route.useParams();
  return <TemplatePage name={template} />;
}
