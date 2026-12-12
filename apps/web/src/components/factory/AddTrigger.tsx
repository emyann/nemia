/**
 * The dialog that adds a card trigger to a factory: the labels a card is given (a selector) and the workflow it starts. The board names
 * the trigger (`triggerNameFor`), so the form asks no name; it refuses, before it sends, labels left blank, no workflow, and a trigger the
 * factory has already (`triggerAddRefusal`). The api still judges the selector, and its refusal is shown in its words.
 *
 * `AddTriggerForm` is the form alone, drawn from its props, for its stories; `AddTrigger` writes the trigger and puts the form in a dialog
 * that scrolls inside itself when the window is short or narrow.
 */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import type { Trigger } from 'objects';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress, CutSelect, CutTextField } from '@/components/look';
import { Body, Button, IconButton, ModalDialog, Title } from '@/components/ui/ds';
import { factoryTriggersQuery } from '@/lib/api/factories';
import { triggers } from '@/lib/api/objects';
import { CUT_MODAL } from '@/lib/classes';
import { REFUSAL_WORDS, triggerAddRefusal, triggerNameFor, type CardTriggerHeld } from '@/lib/automation';

/**
 * The form: the labels and the workflow, and Add, pending while the write is out. A press of Add that the form refuses says why under
 * the fields; a refusal of the api is shown in its words under the buttons.
 * @param props.workflows The workflows the factory offers.
 * @param props.held The card triggers the factory has, as the form compares them.
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last add, or null.
 * @param props.onAdd Called with the labels and the workflow, where the form sends.
 * @param props.onCancel Called where the person closes the box.
 */
export function AddTriggerForm({
  workflows,
  held,
  pending = false,
  error = null,
  onAdd,
  onCancel,
}: {
  workflows: readonly string[];
  held: readonly CardTriggerHeld[];
  pending?: boolean;
  error?: Error | null;
  onAdd: (ask: { labels: string; workflow: string }) => void;
  onCancel: () => void;
}) {
  const [labels, setLabels] = useState('');
  const [workflow, setWorkflow] = useState('');
  const [tried, setTried] = useState(false);
  const refusal = triggerAddRefusal({ labels, workflow: workflow === '' ? null : workflow }, held);
  if (workflows.length === 0)
    return (
      <div data-add-trigger className="flex min-w-0 flex-col gap-4">
        <Body size="medium" colorRole="on-surface-variant" data-add-trigger-none>
          This factory offers no workflow yet.
        </Body>
        <div>
          <Button variant="outlined" data-add-trigger-cancel onPress={onCancel}>
            Cancel
          </Button>
        </div>
      </div>
    );
  return (
    <form
      data-add-trigger
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        setTried(true);
        if (refusal === null) onAdd({ labels: labels.trim(), workflow });
      }}
    >
      <CutTextField
        label="Labels"
        description="A card given all of these starts it, as key=value, separated by commas."
        placeholder="area=cli, work=fix"
        value={labels}
        onChange={setLabels}
        data-add-trigger-labels
      />
      <CutSelect
        label="Starts"
        choices={workflows.map((one) => ({ id: one, label: one }))}
        value={workflow}
        onChange={setWorkflow}
        placeholder="Pick a workflow"
      />
      {tried && refusal !== null && (
        <Body size="medium" role="alert" colorRole="on-surface-variant" data-add-trigger-refusal={refusal}>
          {REFUSAL_WORDS[refusal]}
        </Body>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" data-add-trigger-press pending={pending}>
          Add
        </CutPress>
        <Button variant="outlined" data-add-trigger-cancel onPress={onCancel}>
          Cancel
        </Button>
      </div>
      {error !== null && <Refusal error={error} not="Not added" />}
    </form>
  );
}

/**
 * The dialog: writes the trigger the form sends, named by the board, then reads the factory's triggers again and closes.
 * @param props.factory The factory's name.
 * @param props.workflows The workflows the factory offers.
 * @param props.triggers The factory's triggers, read: their names stay untaken and their card triggers are the ones the form compares.
 * @param props.isOpen Whether the box is open.
 * @param props.onClose Called to close it, after an add too.
 */
export function AddTrigger({
  factory,
  workflows,
  triggers: held,
  isOpen,
  onClose,
}: {
  factory: string;
  workflows: readonly string[];
  triggers: readonly Trigger[];
  isOpen: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const add = useMutation({
    mutationFn: ({ labels, workflow }: { labels: string; workflow: string }) =>
      triggers.put(
        factory,
        triggerNameFor(
          workflow,
          held.map((one) => one.metadata.name),
        ),
        { when: { kind: 'cards', labelSelector: labels }, target: { kind: 'Workflow', name: workflow } },
      ),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: factoryTriggersQuery(factory).queryKey, exact: true });
      onClose();
    },
  });
  const close = () => {
    add.reset();
    onClose();
  };
  const cards = held.flatMap((one) =>
    one.spec.when.kind === 'cards' ? [{ labels: one.spec.when.labelSelector, workflow: one.spec.target.name }] : [],
  );
  return (
    <ModalDialog isOpen={isOpen} onClose={close} title="Add a trigger" className={CUT_MODAL}>
      {isOpen && (
        <CutFrame size={24} className="w-[560px] max-w-full">
          <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
            <div className="flex items-center justify-between gap-4">
              <Title size="medium" component="h2" className="m-0">
                Add a trigger
              </Title>
              <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={close} className="shrink-0" />
            </div>
            <AddTriggerForm
              workflows={workflows}
              held={cards}
              pending={add.isPending}
              error={add.error}
              onAdd={(ask) => add.mutate(ask)}
              onCancel={close}
            />
          </div>
        </CutFrame>
      )}
    </ModalDialog>
  );
}
