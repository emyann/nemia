import { createFileRoute } from '@tanstack/react-router';
import { AddOnPage } from '@/components/library/AddOnPage';
import { LibraryReading } from '@/components/library/LibraryReading';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { addOnQuery } from '@/lib/api/addOns';

/** One add-on, at /add-ons/$addOn: where its steps go, what it adds and brings, and how it is attached (`AddOnPage`). */
export const Route = createFileRoute('/add-ons_/$addOn')({
  staticData: { frame: 'wide' },
  loader: ({ context, params }) => context.queryClient.ensureQueryData(addOnQuery(params.addOn)),
  component: Page,
  pendingComponent: LibraryReading,
  errorComponent: ({ error }) => <ReadTrouble what="the add-on" error={error} />,
});

/** The add-on the address names. */
function Page() {
  const { addOn } = Route.useParams();
  return <AddOnPage name={addOn} />;
}
