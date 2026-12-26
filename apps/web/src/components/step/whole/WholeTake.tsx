/**
 * What an In chip draws: the thing as the step that made it handed it on, read once the chip is pressed, through that step's own chips
 * (`WholeChip`), under a line that names the step and its try and leads to its page on that chip. A thing the run was handed is drawn as
 * the step was told it, else as the run was asked.
 */
import { useState } from 'react';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Reading, ReadingLines, TextLink } from '@/components/look';
import { Markdown } from '@/components/markdown/Markdown';
import { Body } from '@/components/ui/ds';
import { stepLink } from '@/lib/factoryAddress';
import { useChosenTries, useStepView, type RunDetail, type StepView } from '@/lib/runView';
import { chipHolding, outChipsOf, type InChip } from '@/lib/stepChips';
import { stepPartOf, type StepPartModel } from '@/lib/stepPart';
import { GotSaid } from '../part/PartGot';
import { ViewLine } from './ViewLine';
import { readAllOf, type OpensField } from './opensField';
import { WholeChip } from './WholeChip';
import { WholeState } from './WholeState';

/** What the step `maker` made of `thing`, off the run read with it. */
function Made({ run, step, thing, opens }: { run: RunDetail; step: StepView; thing: string; opens: OpensField }) {
  const [now] = useState(() => new Date());
  const tries = useChosenTries();
  const part = stepPartOf(run, step.name, now);
  const outs = outChipsOf(step, part.gave);
  const held = chipHolding(outs, thing);
  const chip = outs.find((one) => one.key === held);
  const to = stepLink(run.factory, run.id, step.name, tries, held ?? undefined);
  if (chip === undefined)
    return (
      <>
        <Body size="medium">
          <TextLink {...to} className="underline">
            {step.name}
          </TextLink>
        </Body>
        <WholeState run={run} step={step} part={part} title={null} headed={false} />
      </>
    );
  return (
    <>
      <ViewLine name={thing}>
        from{' '}
        <TextLink {...to} data-take-from={step.name} className="font-mono underline">
          {step.name}
        </TextLink>
        {step.tries.length > 1 && step.shown !== null && `, try ${step.shown}`}
      </ViewLine>
      <WholeChip run={run} step={step} chip={chip} readAll={readAllOf(opens, step.name, chip, part)} />
    </>
  );
}

/** What another step made: off the run where the page read that step beside its own, else once it is read. */
function FromStep({ run, maker, thing, opens }: { run: RunDetail; maker: string; thing: string; opens: OpensField }) {
  const beside = run.steps.find((s) => s.name === maker);
  const has = beside?.read === true;
  const { view: asked, error } = useStepView(run.id, maker, !has);
  const view = has ? run : asked;
  const step = has ? beside : asked?.steps.find((s) => s.name === maker);
  if (error !== null) return <ReadTrouble what={`the step ${maker}`} error={error} />;
  if (view === undefined || step === undefined || !step.read)
    return (
      <Reading label={`Reading the ${thing}…`} className="flex flex-col gap-4">
        <Body size="medium" component="div" className="contents">
          <ReadingLines widths={['w-1/3', 'w-full', 'w-5/6']} />
        </Body>
      </Reading>
    );
  return <Made run={view} step={step} thing={thing} opens={opens} />;
}

/** What the run was handed, as the step was told it: from another run, the run or a person; the run's own words where it was told none. */
function FromRun({ run, got, take }: { run: RunDetail; got: StepPartModel['got']; take: InChip }) {
  const handed = got === 'none' ? [] : got.filter((line) => line.from === 'other-run' || line.from === 'run');
  return (
    <>
      <ViewLine name={take.thing}>
        from{' '}
        {run.from ? (
          <TextLink to="/inbox/$name" params={{ name: run.from.inbox }} className="underline">
            {take.source}
          </TextLink>
        ) : (
          take.source
        )}
      </ViewLine>
      <div data-take-handed className="max-w-3xl min-w-0 space-y-6">
        {handed.length === 0 ? <Markdown>{run.brief}</Markdown> : handed.map((line, i) => <GotSaid key={i} run={run} line={line} />)}
      </div>
    </>
  );
}

/**
 * The thing an In chip names.
 * @param props.run The run.
 * @param props.got What the step got, as its part's model has it.
 * @param props.take The chip.
 * @param props.opens What opens a step's page on a field of its closeout; null where this is the whole.
 */
export function WholeTake({ run, got, take, opens }: { run: RunDetail; got: StepPartModel['got']; take: InChip; opens: OpensField }) {
  return (
    <div data-step-take={take.thing} className="flex min-w-0 flex-col gap-5">
      {take.maker === null ? (
        <FromRun run={run} got={got} take={take} />
      ) : (
        <FromStep run={run} maker={take.maker} thing={take.thing} opens={opens} />
      )}
    </div>
  );
}
