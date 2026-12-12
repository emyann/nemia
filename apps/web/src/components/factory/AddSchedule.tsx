/**
 * The dialog that adds a schedule to a factory: the workflow it starts, its cron, the time zone it is read in and what each run is asked.
 * A schedule is named by its workflow and a write of that name replaces it, so only a workflow with no schedule is offered, and nothing
 * here edits one in place (`scheduleAddRefusal`). The api still judges the cron and the zone, and its refusal is shown in its words.
 *
 * `AddScheduleForm` is the form alone, drawn from its props, for its stories; `AddSchedule` writes the schedule and puts the form in a
 * dialog that scrolls inside itself when the window is short or narrow.
 */
import { useState } from 'react';
import { useMutation, useQueryClient } from '@tanstack/react-query';
import { XIcon } from 'lucide-react';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame, CutPress, CutSelect, CutTextArea, CutTextField } from '@/components/look';
import { Body, Button, IconButton, ModalDialog, Title } from '@/components/ui/ds';
import { factoryTriggersQuery } from '@/lib/api/factories';
import { schedules } from '@/lib/api/objects';
import { REFUSAL_WORDS, scheduleAddRefusal } from '@/lib/automation';
import { CUT_MODAL } from '@/lib/classes';
import { cronWords } from '@/lib/triggers';

/** What the form sends: the workflow, its cron and brief, and the time zone where one is typed. */
export type ScheduleSent = { workflow: string; cron: string; brief: string; tz?: string };

/** What the form says where no workflow is left to schedule: the factory offers none, or each has a schedule; and Cancel. */
function NothingToSchedule({ none, onCancel }: { none: boolean; onCancel: () => void }) {
  return (
    <div data-add-schedule className="flex min-w-0 flex-col gap-4">
      <Body size="medium" colorRole="on-surface-variant" data-add-schedule-none>
        {none ? 'This factory offers no workflow yet.' : 'Every workflow of this factory has a schedule. Remove one to set it again.'}
      </Body>
      <div>
        <Button variant="outlined" data-add-schedule-cancel onPress={onCancel}>
          Cancel
        </Button>
      </div>
    </div>
  );
}

/**
 * The form, and Add, pending while the write is out. A press of Add that the form refuses says why under the fields; a refusal of the
 * api is shown in its words under the buttons.
 * @param props.workflows The workflows the factory offers.
 * @param props.scheduled The workflows the factory already schedules, which are not offered.
 * @param props.pending Whether the write is out.
 * @param props.error The api's refusal of the last add, or null.
 * @param props.onAdd Called with the schedule, where the form sends.
 * @param props.onCancel Called where the person closes the box.
 */
export function AddScheduleForm({
  workflows,
  scheduled,
  pending = false,
  error = null,
  onAdd,
  onCancel,
}: {
  workflows: readonly string[];
  scheduled: readonly string[];
  pending?: boolean;
  error?: Error | null;
  onAdd: (schedule: ScheduleSent) => void;
  onCancel: () => void;
}) {
  const [workflow, setWorkflow] = useState('');
  const [cron, setCron] = useState('');
  const [tz, setTz] = useState('');
  const [brief, setBrief] = useState('');
  const [tried, setTried] = useState(false);
  const free = workflows.filter((one) => !scheduled.includes(one));
  const refusal = scheduleAddRefusal({ workflow: workflow === '' ? null : workflow, cron, brief }, scheduled);
  const read = cron.trim() === '' ? undefined : cronWords(cron.trim(), tz.trim() === '' ? null : tz.trim());
  if (free.length === 0) return <NothingToSchedule none={workflows.length === 0} onCancel={onCancel} />;
  return (
    <form
      data-add-schedule
      className="flex min-w-0 flex-col gap-4"
      onSubmit={(e) => {
        e.preventDefault();
        if (pending) return;
        setTried(true);
        if (refusal === null) onAdd({ workflow, cron: cron.trim(), brief: brief.trim(), ...(tz.trim() === '' ? {} : { tz: tz.trim() }) });
      }}
    >
      <CutSelect
        label="Workflow"
        choices={free.map((one) => ({ id: one, label: one }))}
        value={workflow}
        onChange={setWorkflow}
        placeholder="Pick a workflow"
      />
      <CutTextField
        label="When, as a cron"
        placeholder="0 9 * * 1-5"
        description={read}
        value={cron}
        onChange={setCron}
        data-add-schedule-cron
      />
      <CutTextField label="Time zone (optional)" description="Empty: the machine's own." value={tz} onChange={setTz} />
      <CutTextArea label="What each run is asked" value={brief} onChange={setBrief} data-add-schedule-brief />
      {tried && refusal !== null && (
        <Body size="medium" role="alert" colorRole="on-surface-variant" data-add-schedule-refusal={refusal}>
          {REFUSAL_WORDS[refusal]}
        </Body>
      )}
      <div className="flex flex-wrap items-center gap-2">
        <CutPress type="submit" data-add-schedule-press pending={pending}>
          Add
        </CutPress>
        <Button variant="outlined" data-add-schedule-cancel onPress={onCancel}>
          Cancel
        </Button>
      </div>
      {error !== null && <Refusal error={error} not="Not added" />}
    </form>
  );
}

/**
 * The dialog: writes the schedule the form sends, named by its workflow, then reads the factory's triggers again and closes.
 * @param props.factory The factory's name.
 * @param props.workflows The workflows the factory offers.
 * @param props.scheduled The workflows the factory already schedules.
 * @param props.isOpen Whether the box is open.
 * @param props.onClose Called to close it, after an add too.
 */
export function AddSchedule({
  factory,
  workflows,
  scheduled,
  isOpen,
  onClose,
}: {
  factory: string;
  workflows: readonly string[];
  scheduled: readonly string[];
  isOpen: boolean;
  onClose: () => void;
}) {
  const queryClient = useQueryClient();
  const add = useMutation({
    mutationFn: ({ workflow, ...schedule }: ScheduleSent) => schedules.put(factory, workflow, schedule),
    onSuccess: async () => {
      await queryClient.invalidateQueries({ queryKey: factoryTriggersQuery(factory).queryKey, exact: true });
      onClose();
    },
  });
  const close = () => {
    add.reset();
    onClose();
  };
  return (
    <ModalDialog isOpen={isOpen} onClose={close} title="Add a schedule" className={CUT_MODAL}>
      {isOpen && (
        <CutFrame size={24} className="w-[560px] max-w-full">
          <div className="flex max-h-[calc(100dvh-2rem-2px)] flex-col gap-4 overflow-y-auto p-4">
            <div className="flex items-center justify-between gap-4">
              <Title size="medium" component="h2" className="m-0">
                Add a schedule
              </Title>
              <IconButton variant="standard" size="xsmall" icon={XIcon} aria-label="Close" onPress={close} className="shrink-0" />
            </div>
            <AddScheduleForm
              workflows={workflows}
              scheduled={scheduled}
              pending={add.isPending}
              error={add.error}
              onAdd={(schedule) => add.mutate(schedule)}
              onCancel={close}
            />
          </div>
        </CutFrame>
      )}
    </ModalDialog>
  );
}
