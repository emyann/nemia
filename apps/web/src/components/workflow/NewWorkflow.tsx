import { Suspense, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { storeQuery } from '../../lib/api/store.ts';
import { CUT_MODAL } from '../../lib/classes';
import { ModalDialog } from 'ui/ds';
import { CutFrame, CutPress } from '@/components/look';
import { loadedLater } from '../frame/loadedLater';
import { SheetReading } from '../frame/SheetReading';

const NewWorkflowForm = loadedLater(() => import('./NewWorkflowForm').then((m) => m.NewWorkflowForm));

/**
 * The New workflow press, the list's one filled action, and its form in the kit's dialog: a new workflow of yours in `folder`, whose page
 * opens in its builder once it is made (`onCreated` is told its name). The form's code is loaded the first time the dialog opens, since the
 * press stands in the frame of every page.
 */
export function NewWorkflow({ folder, onCreated }: { folder: string; onCreated: (name: string) => void }) {
  const [open, setOpen] = useState(false);
  const close = () => setOpen(false);
  return (
    <>
      <CutPress aria-expanded={open} onPress={() => setOpen(true)}>
        New workflow
      </CutPress>
      <ModalDialog isOpen={open} onClose={close} title="New workflow" className={CUT_MODAL}>
        {open && (
          <CutFrame size={24} className="w-[640px] max-w-full">
            <Suspense fallback={<SheetReading label="Reading form…" />}>
              <NewWorkflowForm folder={folder} onCreated={onCreated} onClose={close} />
            </Suspense>
          </CutFrame>
        )}
      </ModalDialog>
    </>
  );
}

/**
 * New workflow as a list's head holds it: the press and its form, for your workflows' folder as the store names it, and the page of the
 * one made, opened in its builder. Nothing until the store is read.
 */
export function NewWorkflowAction() {
  const navigate = useNavigate();
  const { data: store } = useQuery(storeQuery);
  if (!store) return null;
  return (
    <NewWorkflow
      folder={store.workflows}
      onCreated={(name) =>
        void navigate({ to: '/workflows/$from/$workflow', params: { from: 'user', workflow: name }, search: { build: true } })
      }
    />
  );
}
