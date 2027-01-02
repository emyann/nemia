import { createFileRoute } from '@tanstack/react-router';
import { StoragePage } from '@/components/storage/StoragePage';

/** What the store takes on the disk, by kind and by what becomes of it. */
export const Route = createFileRoute('/storage')({
  staticData: { frame: 'wide' },
  component: StoragePage,
});
