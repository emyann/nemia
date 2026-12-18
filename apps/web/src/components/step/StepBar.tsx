/**
/**
 * The frame's side sheet for one step of a run: the step's card, its side panel on the bar's own cut frame in the step's hue
 * (`StepInspector`), and what it was told and its conversation shown in its place only once a person opens them from the card, read from
 * the run's record, which a read again keeps current.
 */
import { useState } from 'react';
import { readGone } from '@/lib/api/gone';
import { useStepView, type RunDetail } from '@/lib/runView';
import { titleOf } from '@/lib/factory';
import { hueOfStep } from '@/lib/stepPart';
import { BarPanel } from '../frame/BarPanel';
import { RunGone } from '../run/RunGone';
import { StepInspector, type BarView } from './StepInspector';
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
  return <StepPanel key={name} id={id} name={name} run={view ?? run} error={error} />;
}

/**
 * What the step bar shows of the step it was chosen for (`shown`, its run and name): its card, what it was told, or its conversation
 * (`kind`); its card scrolled to its Said once when `said`.
 */
type View = { shown: string | null; kind: BarView; said: boolean };

/** The card, chosen for no step: what every step's bar shows first. */
const CARD: View = { shown: null, kind: 'card', said: false };

/**
 * The bar of the step `name` of the run `id`, as `run` was last read and `error` its read's failure, if any: the whole bar is a cut frame
 * in the step's hue, its state word and Open beside Close, and its body the step's card, which opens what it was told, or its
 * conversation, in place until Back, or until its closeout's Read what it said goes back to the card's Said. What the bar shows is the
 * choice of one step, dropped as the bar moves to another: the bar moved to another step, or back, shows that step's card, and the
 * conversation, unmounted, is followed no more.
 * @param props.id The run's id.
 * @param props.name The step's name.
 * @param props.run The run, as it was last read; undefined while it is read.
 * @param props.error Its read's failure, if any.
 */
export function StepPanel({ id, name, run, error }: { id: string; name: string; run: RunDetail | undefined; error: unknown }) {
  const shown = `${id}/${name}`;
  const ticking = useNow(30_000);
  const [chosen, choose] = useState<View>(CARD);
  if (chosen.shown !== null && chosen.shown !== shown) choose(CARD);
  const view = chosen.shown === shown ? chosen : CARD;
  const step = run?.steps.find((s) => s.name === name);
  return (
    <BarPanel
      title={name}
      description={run ? titleOf(run) : id}
      hue={run && step ? hueOfStep(run, name) : 'none'}
      actions={run && step ? <StateTag head={headOf({ run, step: name, now: new Date(ticking) })} /> : undefined}
    >
      <StepBody
        id={id}
        name={name}
        run={run}
        error={error}
        view={view}
        onBack={() => choose(CARD)}
        onSaid={() => choose({ shown, kind: 'card', said: true })}
        onTold={() => choose({ shown, kind: 'told', said: false })}
        onTalk={() => choose({ shown, kind: 'talk', said: false })}
      />
    </BarPanel>
  );
}

/**
 * What the step bar holds for the step `name` of the run `id`, as `run` was last read and `error` its read's failure, if any: what `view`
 * chose, its card or its conversation, with `onBack` to the card and `onSaid` to the card's Said.
 */
function StepBody({
  id,
  name,
  run,
  error,
  view,
  onBack,
  onSaid,
  onTold,
  onTalk,
}: {
  id: string;
  name: string;
  run: RunDetail | undefined;
  error: unknown;
  view: View;
  onBack: () => void;
  onSaid: () => void;
  onTold: () => void;
  onTalk: () => void;
}) {
  if (run && readGone(error)) return <RunGone run={run} />;
  if (!run) return <Unread id={id} error={error} />;
  const step = run.steps.find((s) => s.name === name);
  if (!step) {
    return (
      <p data-no-step className="text-body-medium text-yours">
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
  return (
    <StepInspector
      run={run}
      step={step}
      view={view.kind}
      said={view.said}
      onBack={onBack}
      onSaid={onSaid}
      onTold={onTold}
      onTalk={onTalk}
    />
  );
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
