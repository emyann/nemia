import { Suspense, useState } from 'react';
import { SideSheet } from 'ui/ds';
import { CutPress } from '@/components/look';
import { loadedLater } from '../frame/loadedLater';
import { SheetReading } from '../frame/SheetReading';

const NewCardForm = loadedLater(() => import('./NewCardForm').then((m) => m.NewCardForm));

/**
 * The page's New card: the one filled press of the Inbox, which opens the new card's side sheet (`NewCardForm`), whose code is loaded the
 * first time it opens, since the press stands in the frame of every page. `factory` is the factory the page is of, where it is a factory's.
 */
export function NewCard({ factory }: { factory?: string }) {
  const [open, setOpen] = useState(false);
  return (
    <>
      <CutPress onPress={() => setOpen(true)} data-new-card="">
        New card
      </CutPress>
      <SideSheet variant="modal" title="New card" isOpen={open} onClose={() => setOpen(false)} className="from-yours">
        {open && (
          <Suspense fallback={<SheetReading label="Reading form…" />}>
            <NewCardForm shown={factory} onDone={() => setOpen(false)} />
          </Suspense>
        )}
      </SideSheet>
    </>
  );
}
