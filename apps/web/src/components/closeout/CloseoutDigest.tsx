/**
 * What a step's closeout says in a few lines (`digestOf`), read from its declared fields and never from the step's name: the thing it
 * makes and the steps that take it, its lead field clamped to three lines, a count for each list that holds something, its choice, the
 * values it handed on that are links, and the outlined button that opens the reader (`CloseoutReader`) over the page. The reader is the
 * digest's own state: opened by the button, closed by its Close or Escape, and not in the address.
 */
import { useState } from 'react';
import { digestFieldOf, digestOf } from '@/lib/closeoutDigest';
import { reasonWords } from '@/lib/waitLine';
import type { StepView } from '@/lib/runView';
import type { ViewRun } from '@/lib/viewContext';
import { Body, Button, Label, Tag } from '@/components/ui/ds';
import { CutTag } from '@/components/look';
import { Markdown } from '../markdown/Markdown';
import { CloseoutReader, type Gave } from './CloseoutReader';

/**
 * The digest of a step's closeout.
 * @param props.run The run's facts, as the reader takes them.
 * @param props.step The step.
 * @param props.gave What its part's model says it gave.
 */
export function CloseoutDigest({ run, step, gave }: { run: ViewRun; step: StepView; gave: Gave }) {
  const [open, setOpen] = useState(false);
  const digest = digestOf(
    gave.fields.map(digestFieldOf),
    gave.values.map((v) => ({ name: v.name, value: v.value, link: v.link ?? null })),
  );
  return (
    <div data-closeout-digest className="min-w-0 space-y-2">
      {gave.thing !== null && (
        <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
          <CutTag edge>
            <Tag>{gave.thing}</Tag>
          </CutTag>
          {gave.consumers.length > 0 && (
            <Body size="small" colorRole="on-surface-variant" component="span" className="min-w-0 break-words">
              → {gave.consumers.join(' · ')}
            </Body>
          )}
        </div>
      )}
      {digest.lead && (
        <Body size="medium" component="div" data-digest-lead={digest.lead.field} className="line-clamp-3 break-words">
          <Markdown>{digest.lead.text}</Markdown>
        </Body>
      )}
      {digest.counts.length > 0 && (
        <ul className="flex flex-wrap gap-x-3 gap-y-1">
          {digest.counts.map((c) => (
            <Body key={c.field} size="small" component="li" colorRole="on-surface-variant" data-digest-count={c.field}>
              {c.count} {reasonWords(c.field)}
            </Body>
          ))}
        </ul>
      )}
      {digest.choice && (
        <Body size="small" data-digest-choice={digest.choice.field} className="flex flex-wrap gap-x-2">
          <span className="text-on-surface-variant">{reasonWords(digest.choice.field)}</span>
          <span className="font-mono">{digest.choice.word}</span>
        </Body>
      )}
      {digest.links.length > 0 && (
        <ul className="flex flex-col gap-1">
          {digest.links.map((l, i) => (
            <Body key={`${i}:${l.name}`} size="small" component="li" className="break-all">
              <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
                {l.name}
              </Label>{' '}
              <a
                href={l.link}
                target="_blank"
                rel="noreferrer"
                data-digest-link={l.name}
                className="font-mono font-medium text-on-surface underline underline-offset-2"
              >
                {l.link}
              </a>
            </Body>
          ))}
        </ul>
      )}
      <div>
        <Button variant="outlined" size="small" data-closeout-read onPress={() => setOpen(true)}>
          {gave.thing === null ? 'Read it all' : `Read the ${gave.thing}`}
        </Button>
      </div>
      <CloseoutReader run={run} step={step} gave={gave} isOpen={open} onClose={() => setOpen(false)} />
    </div>
  );
}
