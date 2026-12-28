/**
 * What a proposal changes in one definition, drawn on the proposal's page (`ProposalCard`): the object in a frame of its own, its kind,
 * name and counts over each field that differs under its path in words, its lines diffed with a few lines of context (`fieldChanges`)
 * and drawn by the look's `DiffLines` in green and rose, the words that changed inside a line on a stronger band. A list of tools is
 * read as a set, what entered and what left, with its lines a press away. What it is set against, and when the read is out, is
 * `useProposalFields`'s. Each object and each field has an id (`diffId`) the page's contents list jumps to. A change that widens access
 * says so with the look's mark, in the proposal's widening hue (`widensHue`); a stale proposal says at its diffs that they are against
 * what the object was.
 */
import { widensHue } from '@/lib/proposals';
import { useState } from 'react';
import type { Proposal, ProposalChange } from 'objects';
import { CutFrame, ReadTrouble } from '@/components/look';
import { DiffCount, Reading, ReadingLines, WidensMark } from 'ui/parts';
import { Body, Button, Label } from 'ui/ds';
import { staleAtDiffs } from '@/lib/proposalStatus';
import type { ProposalFields } from '@/lib/useProposalFields';
import { emptyWords, FieldDiff } from 'ui/parts';

/**
 * The id of the diff of `change`, or of its field number `field` where one is given: where the page's contents list jumps to.
 * @param change The change.
 * @param field The field's place among the change's fields; none for the object.
 */
export const diffId = (change: ProposalChange, field?: number) =>
  `diff-${change.resource}-${change.name}${field === undefined ? '' : `-${field}`}`;

/**
 * One change of `proposal` as `entry` reads it (`useProposalFields`), in a frame of its own: its kind, name, field count and lines,
 * a Fold that hides its fields, and each field under its path. While its definition is read, or where that read fails, it says so.
 * @param props.proposal The proposal, whose phase colours WIDENS and says a stale one's diffs are against what it was.
 * @param props.entry The change, its object and its fields.
 */
export function ProposalDiff({ proposal, entry }: { proposal: Proposal; entry: ProposalFields }) {
  const [open, setOpen] = useState(true);
  const { change, object, fields } = entry;
  if (object === undefined) return null;
  const phase = proposal.status.phase;
  return (
    <div
      id={diffId(change)}
      className="scroll-mt-4"
      data-proposal-diff={`${change.resource}/${change.name}`}
      data-diff-widens={change.access === 'widens' ? '' : undefined}
    >
      <CutFrame size={16}>
        <div className="flex flex-wrap items-center gap-x-3 gap-y-1 px-3 py-2">
          <Label size="small" component="span" className="text-on-surface-variant uppercase">
            {object.kind}
          </Label>
          <Body size="medium" component="h2" className="min-w-0 font-mono break-all">
            {change.name}
          </Body>
          <Body size="small" colorRole="on-surface-variant" component="span">
            {fields.length} {fields.length === 1 ? 'field' : 'fields'}
          </Body>
          <DiffCount added={entry.lines.added} removed={entry.lines.removed} />
          {change.access === 'widens' && <WidensMark hue={widensHue(phase)} />}
          <span className="ml-auto">
            <Button variant="text" size="xsmall" onPress={() => setOpen(!open)}>
              {open ? 'Fold' : 'Open'}
            </Button>
          </span>
        </div>
        {open && staleAtDiffs(phase) && (
          <Body
            size="small"
            colorRole="on-surface-variant"
            component="p"
            data-diff-stale
            className="border-t border-outline-variant px-3 py-2"
          >
            Stale: the object changed since. Lines may not apply.
          </Body>
        )}
        {open && entry.read === 'trouble' && (
          <div className="border-t border-outline-variant px-3 py-2" data-diff-reading>
            <ReadTrouble what={`${object.kind} ${change.name} as it stands`} error={entry.error} className="text-on-surface-variant" />
          </div>
        )}
        {open && entry.read === 'reading' && (
          <div className="border-t border-outline-variant px-3 py-2" data-diff-reading>
            <Reading label="Reading definition…">
              <Body size="small" component="div">
                <ReadingLines widths={['w-1/3', 'w-full', 'w-5/6']} />
              </Body>
            </Reading>
          </div>
        )}
        {open && entry.read === 'ready' && fields.length === 0 && (
          <Body size="small" colorRole="on-surface-variant" component="p" className="border-t border-outline-variant px-3 py-2">
            {emptyWords(change.verb)}
          </Body>
        )}
        {open && entry.read === 'ready' && fields.map((field, at) => <FieldDiff key={field.path} id={diffId(change, at)} field={field} />)}
      </CutFrame>
    </div>
  );
}
