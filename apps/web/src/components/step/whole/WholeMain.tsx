/**
 * The main view of a step's page: what the chip shown draws, under the line that names it. An Out chip draws what a node decided or waits
 * on, or its part of the closeout, an In chip what another step handed on, and the page's own views its full report, who asked for each
 * field, its instructions, and what its gate asks, or the files it was answered about. With no chip it says what there is of the step
 * beside its state, and takes no room where that is nothing. A press on a chip brings its view in along the plate, once.
 */
import { digestFieldOf, fieldWords, type StepRoute } from 'objects';
import { SlideAlong, type ChipWay } from '@/components/look';
import { Body } from 'ui/ds';
import { partTitle } from 'ui/facts/fieldTitle';
import { PAGE_VIEWS } from '@/lib/chipAddress';
import { answersShown } from '@/lib/gateAnswered';
import { conditionsShownOf, routeShownOf, type ConditionShown, type RouteShown } from '@/lib/nodeFacts';
import type { RunDetail, StepView } from '@/lib/runView';
import { leftOutOf, type InChip, type OutChip } from '@/lib/stepChips';
import { newsOf } from '@/lib/stepNews';
import type { StepPartModel } from '@/lib/stepPart';
import { GateAsked } from '../../gate/GateAsked';
import { GateAnswered } from '../../gate/GateAnswered';
import { PartGot } from '../part/PartGot';
import { PartSaid } from '../part/PartSaid';
import { StepBody, Told } from '../Told';
import { readAllOf, type OpensField } from './opensField';
import { ViewLine } from './ViewLine';
import { WholeChip } from './WholeChip';
import { WholeFields } from './WholeFields';
import { WholeState } from './WholeState';
import { WholeTake } from './WholeTake';

/** Names as a sentence's list, the first in sentence case: `Risks, worked out`. */
const namesOf = (names: readonly string[]) => names.map((name, i) => (i === 0 ? partTitle(name) : fieldWords(name))).join(', ');

/** The declared fields no chip draws, named: those given empty, and those not given. */
function LeftOut({ gave }: { gave: StepPartModel['gave'] }) {
  const { empty, missing } = leftOutOf(gave === 'none' ? [] : gave.fields.map(digestFieldOf));
  if (empty.length + missing.length === 0) return null;
  return (
    <div data-left-out className="space-y-1">
      {empty.length > 0 && (
        <Body size="small" colorRole="on-surface-variant" data-left-empty>
          Empty: {namesOf(empty)}.
        </Body>
      )}
      {missing.length > 0 && (
        <Body size="small" colorRole="on-surface-variant" data-missing>
          Not given: {namesOf(missing)}.
        </Body>
      )}
    </div>
  );
}

/** Who takes what the closeout's first chip holds, in words: `to implement and review`; nothing where nobody does. */
const takersOf = (gave: StepPartModel['gave']) => {
  const to = gave === 'none' ? [] : gave.consumers;
  if (to.length === 0) return null;
  return `to ${to.length > 1 ? `${to.slice(0, -1).join(', ')} and ${to.at(-1)}` : to[0]}`;
};

/** Who answers a condition's route, in words. */
const ANSWERERS: Record<Extract<StepRoute, { by: unknown }>['by'], string> = {
  table: 'its table',
  script: 'its script',
  judge: 'its judge',
  person: 'a person',
};

/** Who answered the route, or proposes it, or what passed the condition by; null while it has answered none. */
const answeredBy = ({ said, passedBy }: RouteShown) => {
  if (said === null) return passedBy ? 'Passed by' : null;
  if (said.kind === 'skipped') return `Passed by: ${said.condition} took ${said.route}`;
  return `${said.kind === 'took' ? 'Answered' : 'Proposed'} by ${ANSWERERS[said.by]}`;
};

/** How many of the conditions are met. */
const metOf = (conditions: readonly ConditionShown[]) =>
  `${conditions.filter(({ line }) => line.tone === 'good').length} of ${conditions.length} met`;

/** The words beside a node's own chip; for a route not answered, the served message where the page's title does not say it already. */
function NodeWords({ run, step, part, title }: Pick<MainProps, 'run' | 'step' | 'part' | 'title'>) {
  const route = routeShownOf(run, step);
  const news = newsOf(step, part.head);
  if (route !== null) return answeredBy(route) ?? (news === null || news === title ? 'Not answered' : news);
  return metOf(conditionsShownOf(step) ?? []);
}

type MainProps = {
  run: RunDetail;
  step: StepView;
  part: StepPartModel;
  title: string | null;
  ins: readonly InChip[];
  outs: readonly OutChip[];
  shown: string | null;
  opens: OpensField;
  way: ChipWay;
};

/** The gate: the files answered at the try shown, once they are, else what it asks of the current try. */
function GateView({ run, step }: Pick<MainProps, 'run' | 'step'>) {
  const answers = answersShown(step);
  if (answers.length === 0) return <GateAsked key={step.current?.try ?? 0} />;
  return <GateAnswered key={step.shown ?? 0} run={run} step={step} />;
}

/** What the chip shown draws. */
function View({ run, step, part, title, ins, outs, shown, opens, way }: MainProps) {
  const out = outs.find((chip) => chip.key === shown);
  if (out?.of === 'route' || out?.of === 'conditions')
    return (
      <>
        <ViewLine name={out.name}>
          <NodeWords run={run} step={step} part={part} title={title} />
        </ViewLine>
        <WholeChip run={run} step={step} chip={out} readAll={null} />
      </>
    );
  if (out !== undefined) {
    const first = out === outs.find((chip) => chip.of !== 'route' && chip.of !== 'conditions');
    return (
      <>
        <ViewLine name={out.name}>{first && takersOf(part.gave)}</ViewLine>
        <WholeChip run={run} step={step} chip={out} readAll={readAllOf(opens, step.name, out, part)} />
        {first && <LeftOut gave={part.gave} />}
      </>
    );
  }
  const take = ins.find((chip) => chip.key === shown);
  if (take !== undefined) return <WholeTake run={run} got={part.got} take={take} opens={opens} />;
  if (shown === PAGE_VIEWS.gate)
    return (
      <>
        <ViewLine name="Gate" />
        <GateView run={run} step={step} />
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
  if (shown === PAGE_VIEWS.fields)
    return (
      <>
        <ViewLine name="Fields" />
        <WholeFields page={run.workflowPage} owners={step.closeout?.owners ?? {}} gave={part.gave} outs={outs} way={way} />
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
  return <WholeState run={run} step={step} part={part} title={title} headed />;
}

/**
 * The main view.
 * @param props The run, the step and its part; its title, null where it is the step's name; what it takes and what it hands out;
 *   the key of the chip shown, null for none; the instant its times are said at; what opens a step's page on a field a chip cut, null
 * where this is that page; and the way to the step's views.
 */
export function WholeMain(props: MainProps) {
  const at = props.shown ?? 'state';
  const strip = [...props.ins, ...props.outs].map((chip) => chip.key);
  return (
    <section aria-label="What is shown" data-step-main={at} className="min-w-0 has-[[data-step-state]:empty]:hidden">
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
