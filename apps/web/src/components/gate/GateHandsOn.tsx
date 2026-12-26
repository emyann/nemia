/**
 * What a gated step hands on and to which steps: what its author wrote for its gate (`closeout.gateView`), or else the plain form, its
 * first text clamped to four lines and a count for each of its lists. Under either, a link leads to the step's page, and a text or a list
 * cut for want of room ends with one that leads there on the chip that holds it. The plain form is read from the closeout's declared
 * fields (`digestOf`), never from a field's name.
 */
import { useNavigate } from '@tanstack/react-router';
import { CutButton } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { digestFieldOf, digestOf } from '@/lib/closeoutDigest';
import { thingChip } from '@/lib/chipAddress';
import { stepLink } from '@/lib/factoryAddress';
import { useChosenTries, type RunDetail, type StepView } from '@/lib/runView';
import { chipHolding, outChipsOf } from '@/lib/stepChips';
import type { PartGave } from '@/lib/stepPart';
import { useViewContext } from '@/lib/useViewContext';
import type { ViewRun } from '@/lib/viewContext';
import type { View } from '@/lib/viewParts';
import { reasonWords } from '@/lib/waitLine';
import { ViewNode } from '../closeout/ViewNode';
import { Markdown } from '../markdown/Markdown';
import { GateSection } from './GateSection';

/** The plain form of what a step hands on: its first text, and a count for each of its lists. */
function PlainForm({ gave }: { gave: PartGave }) {
  const { lead, counts } = digestOf(gave.fields.map(digestFieldOf), []);
  return (
    <>
      {lead && (
        <Body size="medium" component="div" data-gate-lead={lead.field} className="line-clamp-4 break-words">
          <Markdown>{lead.text}</Markdown>
        </Body>
      )}
      {counts.length > 0 && (
        <ul className="flex flex-wrap gap-x-5 gap-y-1">
          {counts.map((c) => (
            <Body key={c.field} size="small" component="li" colorRole="on-surface-variant" data-gate-count={c.field}>
              <strong className="font-semibold text-on-surface">{c.count}</strong> {reasonWords(c.field)}
            </Body>
          ))}
        </ul>
      )}
    </>
  );
}

/**
 * The section of what `step` hands on.
 * @param props.run The run's facts, as the closeout's view reads them.
 * @param props.step The gated step, as the run's view has it.
 * @param props.gave What it gave, as its part's model has it.
 * @param props.next The steps that wait on the gate, said where the step names nothing it makes.
 */
export function GateHandsOn({
  run,
  step,
  gave,
  next,
}: {
  run: ViewRun & Pick<RunDetail, 'factory'>;
  step: StepView;
  gave: PartGave;
  next: readonly string[];
}) {
  const navigate = useNavigate();
  const tries = useChosenTries();
  const read = (field: string) => {
    const chips = outChipsOf(step, gave);
    const held = chipHolding(chips, field);
    const others = chips.find((chip) => chip.key === held)?.holds.some((one) => one !== field && one !== gave.thing) ?? false;
    void navigate({ ...stepLink(run.factory, run.id, step.name, tries, held ?? undefined), ...(others && { hash: `field:${field}` }) });
  };
  const context = useViewContext(run, step, read);
  const view = step.closeout?.gateView as View | undefined;
  const to = gave.consumers.length > 0 ? gave.consumers : next;
  return (
    <GateSection
      name="hands-on"
      title="It hands on"
      note={
        <>
          {gave.thing !== null && <span className="font-mono text-on-surface">{gave.thing}</span>}
          {to.length > 0 && <span data-gate-next>{` → ${to.join(' · ')}`}</span>}
        </>
      }
    >
      {view === undefined ? (
        <PlainForm gave={gave} />
      ) : (
        <Body size="medium" component="div" data-gate-view className="@container/view">
          <ViewNode view={view} at={view.root} context={context} />
        </Body>
      )}
      <CutButton
        quiet
        {...stepLink(run.factory, run.id, step.name, tries, thingChip(gave.thing))}
        data-closeout-read
        className="self-start"
      >
        {gave.thing === null ? 'Read it all' : `Read the ${gave.thing}`}
      </CutButton>
    </GateSection>
  );
}
