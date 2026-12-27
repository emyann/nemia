/**
 * The frame's side sheet for one step of a run: the regions of the step's page in one column (`StepInspector`), on the bar's own cut frame
 * in the step's hue, read from the run's record, which a read again keeps current.
 */
import { readGone } from '@/lib/api/gone';
import { useStepView, type RunDetail } from '@/lib/runView';
import { titleOf } from '@/lib/factory';
import { hueOfStep } from '@/lib/stepPart';
import { BarPanel } from '../frame/BarPanel';
import { RunGone } from '../run/RunGone';
import { Answered } from '../gate/Ask';
import { StepInspector } from './StepInspector';
import { useAnswered } from './useAnswered';
import { StateTag } from './part/PartHead';
import { headOf } from '@/lib/stepPart';
import { useNow } from '@/lib/useNow';
import { Reading, ReadingLines } from '@/components/look';
import { Skeleton } from '@/components/ui/ds';
import { ReadTrouble } from '@/components/frame/ReadTrouble';

/**
 * The bar for the step `step` of the run `run`, titled by the step and described by its run's title, which reads that step and the steps
 * that hand it what it got, and no other. While the run is read it says so, and `Reading` stands in the step's place while the step is; a
 * run gone from the store, a read that failed and a step the run no longer has are each said in the bar, which stays open until a person
 * closes it: a read never writes the address.
 */
export function StepBar({ run: id, step: name }: { run: string; step: string }) {
  const { run, view, error } = useStepView(id, name);
  return <StepPanel id={id} name={name} run={view ?? run} error={error} />;
}

/**
 * The bar of the step `name` of the run `id`, as `run` was last read and `error` its read's failure, if any: the whole bar is a cut frame
 * in the step's hue, its state word and Open beside Close, and its body the step. It is mounted by its run and step, so a bar moved to
 * another step, or back, shows that step's first view from its top, and takes the focus as it does when it opens. Its hue and its state
 * word say an answer sent from it at once (`useAnswered`).
 * @param props.id The run's id.
 * @param props.name The step's name.
 * @param props.run The run, as it was last read; undefined while it is read.
 * @param props.error Its read's failure, if any.
 * @param props.now The instant its times are said at, else the clock, read again every 30 seconds.
 */
export function StepPanel({
  id,
  name,
  run,
  error,
  now,
}: {
  id: string;
  name: string;
  run: RunDetail | undefined;
  error: unknown;
  now?: Date;
}) {
  const ticking = useNow(30_000);
  const step = run?.steps.find((s) => s.name === name);
  const { shown, onAnswered } = useAnswered(run, name);
  return (
    <BarPanel
      key={`${id}/${name}`}
      title={name}
      description={run ? titleOf(run) : id}
      hue={shown && step ? hueOfStep(shown, name) : 'none'}
      actions={shown && step ? <StateTag head={headOf({ run: shown, step: name, now: now ?? new Date(ticking) })} /> : undefined}
    >
      <Answered.Provider value={onAnswered}>
        <StepBody id={id} name={name} run={run} error={error} now={now} />
      </Answered.Provider>
    </BarPanel>
  );
}

/**
 * What the step bar holds for the step `name` of the run `id`, as `run` was last read and `error` its read's failure, if any.
 */
function StepBody({ id, name, run, error, now }: { id: string; name: string; run: RunDetail | undefined; error: unknown; now?: Date }) {
  if (run && readGone(error)) return <RunGone run={run} />;
  if (!run) return <Unread id={id} error={error} />;
  const step = run.steps.find((s) => s.name === name);
  if (!step) {
    return (
      <p data-no-step className="text-body-medium text-on-surface-variant">
        {titleOf(run)} has no step named {name}.
      </p>
    );
  }
  if (!step.read && error) return <ReadTrouble what={`the step ${name}`} error={error} />;
  if (!step.read)
    return (
      <Reading label="Reading the step…" className="flex flex-col gap-4">
        <ReadingLines widths={['w-full', 'w-5/6', 'w-2/3']} className="text-body-medium" />
        <Skeleton shape="rectangle" className="h-40" />
      </Reading>
    );
  return <StepInspector run={run} step={step} now={now} />;
}

/** A bar's body for the run `id` not read yet: that it is read, or, with `error`, why the read failed. */
export function Unread({ id, error }: { id: string; error: unknown }) {
  return error ? (
    <ReadTrouble what={`the run ${id}`} error={error} />
  ) : (
    <Reading label="Reading the run…" className="flex flex-col gap-4">
      <Skeleton className="w-1/2 text-title-medium" />
      <ReadingLines widths={['w-full', 'w-5/6', 'w-2/3']} className="text-body-medium" />
      <Skeleton shape="rectangle" className="h-40" />
    </Reading>
  );
}
