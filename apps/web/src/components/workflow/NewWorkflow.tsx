import { Suspense, useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { useQuery } from '@tanstack/react-query';
import { storeQuery } from '../../lib/api/store.ts';
import { Reading, ReadingLines } from 'ui/parts';
import { CutDialog, CutPress } from '@/components/look';
import { loadedLater } from '../frame/loadedLater';

const NewWorkflowForm = loadedLater(() => import('./NewWorkflowForm').then((m) => m.NewWorkflowForm));

/**
 * The New workflow press, the list's one filled action, and its form in a dialog: a new workflow of yours in `folder`, whose page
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
      <CutDialog kind="yours" mark="workflows" width={640} fromYours isOpen={open} onClose={close} title="New workflow">
        <Suspense
          fallback={
            <Reading label="Reading form…">
              <ReadingLines widths={['w-full', 'w-5/6', 'w-2/3', 'w-full', 'w-3/4']} className="gap-3" />
            </Reading>
          }
        >
          <NewWorkflowForm folder={folder} onCreated={onCreated} onClose={close} />
        </Suspense>
      </CutDialog>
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
