import { createFileRoute } from '@tanstack/react-router';
import { AddOnsPage } from '@/components/library/AddOnsPage';
import { LibraryReading } from '@/components/library/LibraryReading';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { addOnsQuery } from '@/lib/api/addOns';

/** The Library's Add-ons, at /add-ons: the add-ons Nemia builds in, in a grid or a list (`AddOnsPage`). */
export const Route = createFileRoute('/add-ons')({
  staticData: { frame: 'wide' },
  loader: ({ context }) => context.queryClient.ensureQueryData(addOnsQuery),
  component: () => <AddOnsPage />,
  pendingComponent: LibraryReading,
  errorComponent: ({ error }) => <ReadTrouble what="the add-ons" error={error} />,
});
