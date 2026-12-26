/**
 * What a gated step hands on and to which steps: what its author wrote for its gate (`closeout.gateView`), or else the plain form, its
 * first text clamped to four lines and a count for each of its lists. Under either, a press opens the whole closeout in its view
 * (`CloseoutReader`), and a text or a list cut for want of room ends with one that opens it at that field. The plain form is read from
 * the closeout's declared fields (`digestOf`), never from a field's name. Nothing here moves but the reader's sheet.
 */
import { useState } from 'react';
import { Body, Button } from '@/components/ui/ds';
import { digestFieldOf, digestOf } from '@/lib/closeoutDigest';
import type { StepView } from '@/lib/runView';
import { useViewContext } from '@/lib/useViewContext';
import type { ViewRun } from '@/lib/viewContext';
import type { View } from '@/lib/viewParts';
import { reasonWords } from '@/lib/waitLine';
import { CloseoutReader, type Gave } from '../closeout/CloseoutReader';
import { ViewNode } from '../closeout/ViewNode';
import { Markdown } from '../markdown/Markdown';
import { GateSection } from './GateSection';

/** The plain form of what a step hands on: its first text, and a count for each of its lists. */
function PlainForm({ gave }: { gave: Gave }) {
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
export function GateHandsOn({ run, step, gave, next }: { run: ViewRun; step: StepView; gave: Gave; next: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const [at, setAt] = useState<string | null>(null);
  const read = (field: string | null) => {
    setAt(field);
    setOpen(true);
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
      <Button variant="outlined" size="small" data-closeout-read onPress={() => read(null)}>
        {gave.thing === null ? 'Read it all' : `Read the ${gave.thing}`}
      </Button>
      <CloseoutReader run={run} step={step} gave={gave} at={at} isOpen={open} onClose={() => setOpen(false)} />
    </GateSection>
  );
}
