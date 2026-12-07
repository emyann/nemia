/**
 * What a proposal changes in one definition, drawn under the line its card gives it (`ProposalCard`): each field that differs under its
 * path in words, its lines diffed with a few lines of context (`fieldChanges`), drawn by the look's `DiffLines` in green and rose, the
 * words that changed inside a line on a stronger band. A list of tools is read as a set, what entered and what left, with its lines a
 * press away. The side it is set against is the definition as it stood before the proposal applied (`status.before`) once it has, and
 * until then the definition as it stands now, read live (`definitionNowQuery`); one the proposal makes is all added, one it removes all
 * removed. A change that widens access is edged in the proposal's widening hue (`widensHue`).
 */
import { useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import { RESOURCE_PLURALS, type ChangeVerb, type Proposal, type ProposalChange, type ProposedObject } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { DiffCount, DiffLines, ReadingLines, Reading } from '@/components/look';
import { Body, Button } from '@/components/ui/ds';
import { definitionNowQuery } from '@/lib/api/proposals';
import { edged } from '@/lib/meaning';
import { markedRows } from '@/lib/diffRows';
import { fieldChanges, proposedOf, type FieldChange } from '@/lib/proposalDiff';
import { widensHue } from '@/lib/proposals';
import { cn } from '@/lib/utils';

/** How many lines of `kind` a field's diff holds. */
const countOf = (field: FieldChange, kind: 'added' | 'removed') => field.lines.filter((line) => line.kind === kind).length;

/** The words over a set: how many tools entered, how many left, how many stayed. */
const setWords = (set: NonNullable<FieldChange['set']>) => `${set.entered.length} in, ${set.left.length} out, ${set.kept} kept`;

/** One field's diff: its path with its counts, then its lines; a list of tools as a set, its lines a press away. */
function FieldDiff({ field }: { field: FieldChange }) {
  const [lines, setLines] = useState(false);
  const set = field.set;
  return (
    <section data-diff-field={field.path} className="border border-outline-variant">
      <Body size="small" component="h3" className="flex items-baseline justify-between gap-2 px-2 py-1">
        <span className="min-w-0 break-all font-mono">{field.path}</span>
        <DiffCount added={set ? set.entered.length : countOf(field, 'added')} removed={set ? set.left.length : countOf(field, 'removed')} />
      </Body>
      {set && (
        <Body
          size="small"
          colorRole="on-surface-variant"
          component="div"
          className="flex items-center justify-between gap-2 border-t border-outline-variant px-2 py-1"
        >
          <span data-diff-set>{setWords(set)}</span>
          <Button variant="text" size="xsmall" onPress={() => setLines(!lines)}>
            {lines ? 'Hide the lines' : 'Show it as lines'}
          </Button>
        </Body>
      )}
      {set && !lines ? <DiffLines rows={set.rows} numbered={false} /> : <DiffLines rows={markedRows(field.lines)} />}
    </section>
  );
}

/** The words over the diff of a change by `verb`: what it is set against, `kept` where the proposal kept it as it stood. */
const againstOf = (verb: ChangeVerb, kept: boolean, empty: boolean) => {
  if (verb === 'create') return 'It is new: every field is added.';
  if (verb === 'delete') return 'It is removed: every field goes.';
  if (empty) return 'No field differs.';
  return kept ? 'Set against it as it stood before this applied.' : 'Set against it as it stands now.';
};

/** The proposal's object `object`, as `change` names it, diffed against `before`, its spec as it stood (`kept`) or stands. */
function Fields({
  proposal,
  change,
  object,
  before,
  kept,
}: {
  proposal: Proposal;
  change: ProposalChange;
  object: ProposedObject;
  before: unknown;
  kept: boolean;
}) {
  const after = change.verb === 'delete' ? undefined : proposedOf(object.kind, before, object.spec);
  const fields = fieldChanges(object.kind, change.name, before, after);
  const widens = change.access === 'widens';
  return (
    <div
      data-proposal-diff={`${change.resource}/${change.name}`}
      data-diff-widens={widens ? '' : undefined}
      className={cn('flex flex-col gap-2', widens && ['border-l-2 pl-3', edged[widensHue(proposal.status.phase)]])}
    >
      <Body size="small" colorRole="on-surface-variant">
        {againstOf(change.verb, kept, fields.length === 0)}
      </Body>
      {fields.map((field) => (
        <FieldDiff key={field.path} field={field} />
      ))}
    </div>
  );
}

/** The diff of `object` against the definition as it stands now, read live in `factory`, while that read is out or refused. */
function LiveFields({
  factory,
  proposal,
  change,
  object,
}: {
  factory: string;
  proposal: Proposal;
  change: ProposalChange;
  object: ProposedObject;
}) {
  const now = useQuery(definitionNowQuery(factory, object.kind, change.name));
  if (now.data !== undefined)
    return <Fields proposal={proposal} change={change} object={object} before={now.data ?? undefined} kept={false} />;
  return (
    <div data-proposal-diff={`${change.resource}/${change.name}`} data-diff-reading>
      {now.error ? (
        <ReadTrouble what={`${object.kind} ${change.name} as it stands`} error={now.error} className="text-on-surface-variant" />
      ) : (
        <Reading label="Reading the definition as it stands…">
          <Body size="small" component="div">
            <ReadingLines widths={['w-1/3', 'w-full', 'w-5/6']} />
          </Body>
        </Reading>
      )}
    </div>
  );
}

/**
 * The fields `change` of `proposal` changes, in the factory `factory`: against the definition as it stood before the proposal applied,
 * which it keeps, or as it stands now until then; nothing to set a definition it makes against.
 */
export function ProposalDiff({ factory, proposal, change }: { factory: string; proposal: Proposal; change: ProposalChange }) {
  const object = proposal.spec.objects.find((o) => RESOURCE_PLURALS[o.kind] === change.resource && o.metadata.name === change.name);
  if (object === undefined) return null;
  const kept = proposal.status.before;
  if (kept !== undefined) {
    const before = kept.find((b) => b.kind === object.kind && b.metadata.name === change.name)?.spec;
    return <Fields proposal={proposal} change={change} object={object} before={before} kept />;
  }
  if (change.verb === 'create') return <Fields proposal={proposal} change={change} object={object} before={undefined} kept={false} />;
  return <LiveFields factory={factory} proposal={proposal} change={change} object={object} />;
}
