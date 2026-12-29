import { useState } from 'react';
import { XIcon } from 'lucide-react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { createWorkflow, workflowsQuery } from '../../lib/api/workflows.ts';
import type { WorkflowStepSpec } from '../../lib/api/library.ts';
import { firstStep, listedWith } from '../../lib/builder';
import { rereadWorkflows } from '../../lib/placed';
import { Body, Button, IconButton, Radio, RadioGroup, TextField, Title } from 'ui/ds';
import { CutPress } from '@/components/look';

/** Where a workflow's steps may work, each with the words a person chooses it by: none is chosen for them. */
const PLACES: ReadonlyArray<{ place: NonNullable<WorkflowStepSpec['place']>; label: string; hint: string }> = [
  { place: 'git', label: 'Git branches', hint: "In the run's repository." },
  { place: 'folder', label: 'Plain folders', hint: 'No git.' },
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
      label="Workspace"
      value={place}
      onChange={(next) => onChange(next as NonNullable<WorkflowStepSpec['place']>)}
      className="grid gap-2 @md/page:grid-cols-2"
    >
      {PLACES.map((p) => (
        <Radio key={p.place} value={p.place}>
          <span className="flex flex-col gap-0.5">
            <Body size="medium" component="span" className="font-medium">
              {p.label}
            </Body>
            <Body size="small" component="span" className="text-on-surface-variant">
              {p.hint}
            </Body>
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
      <Body size="medium" className="font-medium text-on-failure-container">
        Not made. The api refused it:
      </Body>
      <Body size="small" className="font-mono whitespace-pre-wrap break-words text-on-failure-container">
        {message}
      </Body>
    </div>
  );
}

/**
 * The form of a new workflow of yours, in `folder`, your workflows' folder: its name — its folder's — and a first step, a name, what it
 * is told and where it works, which a person chooses (`POST /api/namespaces/default/workflows`). Once made, `onCreated` is told its name,
 * and `onClose` is called. Refused in the api's words: a name taken, or a step the package refuses.
 */
export function NewWorkflowForm({
  folder,
  onCreated,
  onClose,
}: {
  folder: string;
  onCreated: (name: string) => void;
  onClose: () => void;
}) {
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
          <Title size="medium" component="h2" className="m-0" title={`Saved under ${folder}/.`}>
            New workflow
          </Title>
        </div>
        <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={onClose} className="shrink-0" />
      </div>
      <TextField label="Description" value={description} onChange={setDescription} placeholder="What it is for" />
      <div className="grid gap-3 @md/page:grid-cols-2">
        <TextField label="Workflow name" value={name} onChange={setName} placeholder="triage" inputClassName="font-mono" />
        <TextField label="First step" value={step} onChange={setStep} placeholder="plan" inputClassName="font-mono" />
      </div>
      <TextField label="Instructions" multiline value={body} onChange={setBody} />
      <PlaceChoice place={place} onChange={setPlace} />
      <div className="flex flex-wrap items-center gap-2">
        <CutPress pending={create.isPending} type="submit" isDisabled={!name.trim() || !description.trim() || !first}>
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
