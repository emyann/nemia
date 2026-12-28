/**
 * What one chip draws: a node's route or its conditions; or, of a closeout, its nodes of the closeout's view, or what the closeout hands on
 * beside its fields, its replies, its files and its values. It is the container the view's parts lay out in (`@container/view`), and says
 * nothing of where it is drawn: the step's own, or that of a step that takes the thing.
 */
import { Artifacts, FileChips, Values } from '@/components/run/Artifacts';
import { outChip, type NodeChip } from '@/lib/chipAddress';
import { HeadingUnder } from '@/lib/headingUnder';
import type { RunDetail, StepView } from '@/lib/runView';
import { closeoutViewOf, type OutChip } from '@/lib/stepChips';
import { conditionsShownOf, routeShownOf } from '@/lib/nodeFacts';
import { stepFilesOf } from '@/lib/stepPart';
import { useViewContext } from '@/lib/useViewContext';
import type { ViewContext } from '@/lib/viewContext';
import { ViewNode } from '../../closeout/ViewNode';
import { useGateTaken } from '../../gate/GateHeld';
import { Conditions } from './Conditions';
import { RouteTaken } from './RouteTaken';
import { Replies } from '../Outcome';

/** The files the step handed on, those its closeout named in the frame, and a chip for each it did not. */
function FilesOf({ run, step }: { run: RunDetail; step: StepView }) {
  const { named, unnamed } = stepFilesOf(step);
  return (
    <div className="flex min-w-0 flex-col gap-4">
      {named.length > 0 && <Artifacts artifacts={named} run={run.id} step={step.name} />}
      {unnamed.length > 0 && <FileChips files={unnamed} run={run.id} step={step.name} />}
    </div>
  );
}

type ChipProps = { run: RunDetail; step: StepView; chip: OutChip; readAll: ViewContext['does']['readAll'] };

/** What the node decided, or what it waits on. */
function NodeOf({ run, step, of }: { run: RunDetail; step: StepView; of: NodeChip }) {
  if (of === 'route') return <RouteTaken step={step.name} route={routeShownOf(run, step)} />;
  return <Conditions step={step.name} conditions={conditionsShownOf(step)} />;
}

/**
 * The nodes of the view the chip draws, with nothing left to answer once the api has taken an answer: one alone under the chip's own
 * name, several each under its title.
 */
function NodesOf({ run, step, chip, readAll }: ChipProps) {
  const context = useViewContext(run, step, useGateTaken(step.name), readAll);
  const view = closeoutViewOf(step);
  if (view === null) return null;
  const [alone] = chip.nodes;
  if (alone !== undefined && chip.key !== outChip(view.root)) return <ViewNode view={view} at={alone} context={context} held named />;
  const elements = { ...view.elements, chip: { type: 'Stack' as const, props: {}, children: [...chip.nodes] } };
  return <ViewNode view={{ root: 'chip', elements }} at="chip" context={context} />;
}

/**
 * What the chip draws.
 * @param props.run The run.
 * @param props.step The step it is of.
 * @param props.chip The chip.
 * @param props.readAll Opens the whole of a field; null where this is the whole, and nothing is cut.
 */
export function WholeChip({ run, step, chip, readAll }: ChipProps) {
  return (
    <HeadingUnder value="h3">
      <div data-chip-view={chip.key} className="@container/view min-w-0">
        {chip.of === 'route' || chip.of === 'conditions' ? (
          <NodeOf run={run} step={step} of={chip.of} />
        ) : chip.of === 'replies' ? (
          <div className="max-w-3xl">
            <Replies replies={step.closeout?.replies ?? []} />
          </div>
        ) : chip.of === 'files' ? (
          <FilesOf run={run} step={step} />
        ) : chip.of === 'values' ? (
          <Values values={step.closeout?.values ?? []} />
        ) : (
          <NodesOf run={run} step={step} chip={chip} readAll={readAll} />
        )}
      </div>
    </HeadingUnder>
  );
}
