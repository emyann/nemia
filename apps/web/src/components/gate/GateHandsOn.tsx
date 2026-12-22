/**
 * What a gated step hands on and to which steps, in the plain form: its first text clamped to four lines, a count for each of its lists,
 * and a press that opens the whole closeout in its view (`CloseoutReader`). It is read from the closeout's declared fields
 * (`digestOf`), never from a field's name.
 */
import { useState } from 'react';
import { Body, Button } from '@/components/ui/ds';
import { digestFieldOf, digestOf } from '@/lib/closeoutDigest';
import type { StepView } from '@/lib/runView';
import { reasonWords } from '@/lib/waitLine';
import { CloseoutReader, type Gave } from '../closeout/CloseoutReader';
import { Markdown } from '../markdown/Markdown';
import { GateSection } from './GateSection';

/**
 * The section of what `step` hands on.
 * @param props.step The gated step, as the run's view has it.
 * @param props.gave What it gave, as its part's model has it.
 * @param props.next The steps that wait on the gate, said where the step names nothing it makes.
 */
export function GateHandsOn({ step, gave, next }: { step: StepView; gave: Gave; next: readonly string[] }) {
  const [open, setOpen] = useState(false);
  const { lead, counts } = digestOf(gave.fields.map(digestFieldOf), []);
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
      <Button variant="outlined" size="small" data-closeout-read onPress={() => setOpen(true)}>
        {gave.thing === null ? 'Read it all' : `Read the ${gave.thing}`}
      </Button>
      <CloseoutReader step={step} gave={gave} isOpen={open} onClose={() => setOpen(false)} />
    </GateSection>
  );
}
