import { useState } from 'react';
import { useNavigate } from '@tanstack/react-router';
import { XIcon } from 'lucide-react';
import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { storeQuery } from '../../lib/api/store.ts';
import { CUT_MODAL } from '../../lib/classes';
import { createWorkflow, workflowsQuery } from '../../lib/api/workflows.ts';
import type { WorkflowStepSpec } from '../../lib/api/library.ts';
import { firstStep, listedWith } from '../../lib/builder';
import { rereadWorkflows } from '../../lib/placed';
import { Button, IconButton, ModalDialog, Radio, RadioGroup, TextField, Title } from '@/components/ui/ds';
import { CutFrame, CutPress } from '@/components/look';

/** Where a workflow's steps may work, each with the words a person chooses it by: none is chosen for them. */
const PLACES: ReadonlyArray<{ place: NonNullable<WorkflowStepSpec['place']>; label: string; hint: string }> = [
  { place: 'git', label: "On a repository's branches", hint: 'each step on a branch of the repository the run is started in' },
  { place: 'folder', label: 'In folders the run makes', hint: 'each step in a folder of its own, with no git repository' },
];

/** The places a person chooses a new workflow's steps to work in, as radios: `place` chosen, none while it is null. */
function PlaceChoice({
  place,
  onChange,
}: {
  place: WorkflowStepSpec['place'];
  onChange: (place: NonNullable<WorkflowStepSpec['place']>) => void;
}) {
  return (
    <RadioGroup
      label="Where its steps work"
      value={place}
      onChange={(next) => onChange(next as NonNullable<WorkflowStepSpec['place']>)}
      className="grid gap-2 @md/page:grid-cols-2"
    >
      {PLACES.map((p) => (
        <Radio key={p.place} value={p.place}>
          <span className="flex flex-col gap-0.5">
            <span className="text-body-medium font-medium">{p.label}</span>
            <span className="text-body-small text-on-surface-variant">{p.hint}</span>
          </span>
        </Radio>
      ))}
    </RadioGroup>
  );
}

/** Why the api made nothing: `message`, its words. */
function Refused({ message }: { message: string }) {
  return (
    <div data-refused className="space-y-1 border border-failure bg-failure-container px-3 py-2">
      <p className="text-body-medium font-medium text-on-failure-container">Not made. The api refused it:</p>
      <p className="font-mono text-body-small whitespace-pre-wrap break-words text-on-failure-container">{message}</p>
    </div>
  );
}

/**
 * The form of a new workflow of yours, in `folder`, your workflows' folder: its name — its folder's — and a first step, a name, what it
 * is told and where it works, which a person chooses (`POST /api/namespaces/default/workflows`). Once made, `onCreated` is told its name,
 * and `onClose` is called. Refused in the api's words: a name taken, or a step the package refuses.
 */
function NewWorkflowForm({ folder, onCreated, onClose }: { folder: string; onCreated: (name: string) => void; onClose: () => void }) {
  const queryClient = useQueryClient();
  const [name, setName] = useState('');
  const [description, setDescription] = useState('');
  const [step, setStep] = useState('');
  const [body, setBody] = useState('');
  const [place, setPlace] = useState<WorkflowStepSpec['place']>(null);
  const first = firstStep(step, body, place);
  const create = useMutation({
    mutationFn: (made: NonNullable<typeof first>) => createWorkflow(name, made, description),
    onSuccess: (made) => {
      onCreated(made.name);
      queryClient.setQueryData(workflowsQuery.queryKey, (list) => listedWith(list, made));
      void rereadWorkflows(queryClient);
      onClose();
    },
  });
  return (
    <form
      aria-label="New workflow"
      className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-3 overflow-y-auto p-4"
      onSubmit={(event) => {
        event.preventDefault();
        if (first) create.mutate(first);
      }}
    >
      <div className="flex items-start justify-between gap-4">
        <div className="space-y-0.5">
          <Title size="medium" component="h2" className="m-0">
            New workflow
          </Title>
          <p className="text-body-small text-on-surface-variant">
            A folder of yours, under <code className="font-mono break-all">{folder}/</code>, with its first step and a line saying what it
            is for. Its page opens in its builder.
          </p>
        </div>
        <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={onClose} className="shrink-0" />
      </div>
      <TextField label="Description" value={description} onChange={setDescription} placeholder="What this workflow is for, in one line" />
      <div className="grid gap-3 @md/page:grid-cols-2">
        <TextField label="Workflow name" value={name} onChange={setName} placeholder="triage" inputClassName="font-mono" />
        <TextField label="First step" value={step} onChange={setStep} placeholder="plan" inputClassName="font-mono" />
      </div>
      <TextField label="What it is told" multiline value={body} onChange={setBody} />
      <PlaceChoice place={place} onChange={setPlace} />
      <div className="flex flex-wrap items-center gap-2">
        <CutPress pending={create.isPending} type="submit" isDisabled={!name.trim() || !description.trim() || !first || create.isPending}>
          {create.isPending ? 'Making…' : 'Make it'}
        </CutPress>
        <Button variant="outlined" onPress={onClose}>
          Cancel
        </Button>
      </div>
      {create.isError && <Refused message={create.error.message} />}
    </form>
  );
}

/**
 * The New workflow press, the list's one filled action, and its form in the kit's dialog: a new workflow of yours in `folder`, whose page
 * opens in its builder once it is made (`onCreated` is told its name).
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
            <NewWorkflowForm folder={folder} onCreated={onCreated} onClose={close} />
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
