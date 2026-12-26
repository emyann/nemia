/**
 * The main view of a step's page: what the chip shown draws, under the line that names it. An Out chip draws its part of the closeout, an
 * In chip what another step handed on, and the page's own views its full report, its instructions, and what its gate asks. With no chip
 * it says where the step stands. A press on a chip brings its view in along the plate, once.
 */
import { SlideAlong } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { digestFieldOf, partTitle } from '@/lib/closeoutDigest';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import type { RunDetail, StepView } from '@/lib/runView';
import { leftOutOf, type InChip, type OutChip } from '@/lib/stepChips';
import type { StepPartModel } from '@/lib/stepPart';
import { reasonWords } from '@/lib/waitLine';
import { GateAsked } from '../../gate/GateAsked';
import { PartGot } from '../part/PartGot';
import { PartSaid } from '../part/PartSaid';
import { StepBody, Told } from '../Told';
import { readAllOf, type OpensField } from './opensField';
import { ViewLine } from './ViewLine';
import { WholeChip } from './WholeChip';
import { WholeState } from './WholeState';
import { WholeTake } from './WholeTake';

/** Names as a sentence's list, the first in sentence case: `Risks, worked out`. */
const namesOf = (names: readonly string[]) => names.map((name, i) => (i === 0 ? partTitle(name) : reasonWords(name))).join(', ');

/** The declared fields no chip draws, named: those given empty, and those not given. */
function LeftOut({ gave }: { gave: StepPartModel['gave'] }) {
  const { empty, missing } = leftOutOf(gave === 'none' ? [] : gave.fields.map(digestFieldOf));
  if (empty.length + missing.length === 0) return null;
  return (
    <div data-left-out className="space-y-1">
      {empty.length > 0 && (
        <Body size="small" colorRole="on-surface-variant" data-left-empty>
          {namesOf(empty)} {empty.length === 1 ? 'is' : 'are'} empty.
        </Body>
      )}
      {missing.length > 0 && (
        <Body size="small" data-missing className="text-yours">
          Not given: {namesOf(missing)}.
        </Body>
      )}
    </div>
  );
}

/** Who takes what the first chip holds, in words: `to implement and review`; nothing where nobody does. */
const takersOf = (gave: StepPartModel['gave']) => {
  const to = gave === 'none' ? [] : gave.consumers;
  if (to.length === 0) return null;
  return `to ${to.length > 1 ? `${to.slice(0, -1).join(', ')} and ${to.at(-1)}` : to[0]}`;
};

type MainProps = {
  run: RunDetail;
  step: StepView;
  part: StepPartModel;
  title: string | null;
  ins: readonly InChip[];
  outs: readonly OutChip[];
  shown: string | null;
  opens: OpensField;
};

/** What the chip shown draws. */
function View({ run, step, part, title, ins, outs, shown, opens }: MainProps) {
  const out = outs.find((chip) => chip.key === shown);
  if (out !== undefined)
    return (
      <>
        <ViewLine name={out.name}>{out === outs[0] && takersOf(part.gave)}</ViewLine>
        <WholeChip run={run} step={step} chip={out} readAll={readAllOf(opens, step.name, out, part)} />
        {out === outs[0] && <LeftOut gave={part.gave} />}
      </>
    );
  const take = ins.find((chip) => chip.key === shown);
  if (take !== undefined) return <WholeTake run={run} got={part.got} take={take} opens={opens} />;
  if (shown === PAGE_VIEWS.gate)
    return (
      <>
        <ViewLine name="Gate" />
        <GateAsked key={step.current?.try ?? 0} />
      </>
    );
  if (shown === PAGE_VIEWS.report && part.said !== 'none')
    return (
      <>
        <ViewLine name="Full report" />
        <div className="max-w-3xl min-w-0">
          <PartSaid step={step} said={part.said} open />
        </div>
      </>
    );
  if (shown === PAGE_VIEWS.told && part.detail !== 'none')
    return (
      <>
        <ViewLine name="Instructions" />
        {part.got !== 'none' && <PartGot run={run} got={part.got} />}
        <StepBody body={part.detail.body} layers={part.detail.layers} />
        <Told told={part.detail.told} layers={part.detail.layers} parts={part.detail.task} filed={step.taskId !== null} open />
      </>
    );
  return <WholeState run={run} step={step} part={part} title={title} />;
}

/**
 * The main view.
 * @param props The run, the step and its part; its title, null where it is the step's name; what it takes and what it hands out;
 *   the key of the chip shown, null for none; and what opens a step's page on a field a chip cut, null where this is that page.
 */
export function WholeMain(props: MainProps) {
  const at = props.shown ?? 'state';
  const strip = [...props.ins, ...props.outs].map((chip) => chip.key);
  return (
    <section aria-label="What is shown" data-step-main={at} className="min-w-0">
      <SlideAlong at={at} strip={strip} className="flex min-w-0 flex-col gap-5">
        <Views {...props} />
      </SlideAlong>
    </section>
  );
}

/** The view drawn as the page's text. */
const Views = (props: MainProps) => (
  <Body size="medium" component="div" className="contents">
    <View {...props} />
  </Body>
);
