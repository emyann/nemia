/**
 * What a proposal changes in one definition, drawn under the line its card gives it (`ProposalCard`): each field that differs under its
 * path in words, its lines diffed with a few lines of context (`fieldChanges`), coloured as a run's diff is (`DIFF_LINE_CLASS`). The side
 * it is set against is the definition as it stood before the proposal applied (`status.before`) once it has, and until then the
 * definition as it stands now, read live (`definitionNowQuery`); one the proposal makes is all added, one it removes all removed. A
 * change that widens access is edged in the proposal's widening hue (`widensHue`).
 */
import { useQuery } from '@tanstack/react-query';
import { RESOURCE_PLURALS, type ChangeVerb, type Proposal, type ProposalChange, type ProposedObject } from 'objects';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { ReadingLines, Reading } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { definitionNowQuery } from '@/lib/api/proposals';
import { edged } from '@/lib/meaning';
import { fieldChanges, proposedOf, type FieldChange, type FieldLine } from '@/lib/proposalDiff';
import { widensHue } from '@/lib/proposals';
import { cn } from '@/lib/utils';
import { DIFF_LINE_CLASS } from './Decide';

/** The mark a line of a field's diff opens with. */
const MARK: Record<FieldLine['kind'], string> = { added: '+ ', removed: '- ', context: '  ', hunk: '… ' };

/** One field's diff: its path, then its lines. */
function FieldDiff({ field }: { field: FieldChange }) {
  return (
    <section data-diff-field={field.path} className="border border-outline-variant">
      <Body size="small" component="h3" className="px-2 py-1 font-mono break-all">
        {field.path}
      </Body>
      <Body size="small" component="div" className="contents">
        <pre className="max-h-96 overflow-auto border-t border-outline-variant py-1 font-mono leading-snug">
          {field.lines.map((line, i) => (
            <span key={i} data-line={line.kind} className={cn('block w-max min-w-full whitespace-pre px-2', DIFF_LINE_CLASS[line.kind])}>
              {MARK[line.kind]}
              {line.text}
            </span>
          ))}
        </pre>
      </Body>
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
