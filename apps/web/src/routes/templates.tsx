import { createFileRoute } from '@tanstack/react-router';
import { TemplatesPage } from '@/components/library/TemplatesPage';
import { LibraryReading } from '@/components/library/LibraryReading';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { templatesQuery } from '@/lib/api/templates';

/** The Library's Templates, at /templates: the templates Nemia builds in that a factory is made from (`TemplatesPage`). */
export const Route = createFileRoute('/templates')({
  staticData: { frame: 'wide' },
  loader: ({ context }) => context.queryClient.ensureQueryData(templatesQuery),
  component: () => <TemplatesPage />,
  pendingComponent: LibraryReading,
  errorComponent: ({ error }) => <ReadTrouble what="the templates" error={error} />,
});
