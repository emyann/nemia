import { ShieldAlert } from 'lucide-react';
import type { AccessChange, ChangeVerb, ProposableKind, ProposalPhase } from 'objects';
import { ink } from '@/lib/meaning';
import { widensHue } from '@/lib/proposals';
import { cn } from '@/lib/utils';
import { CutTag } from './CutTag';
import { DiffCount, DiffSquares } from './Diff';
import { Glyph, type GlyphName } from './Glyph';

/** The board's own glyph for each kind a proposal carries, so a tenth kind fails the typecheck until it is drawn. */
const KIND_GLYPH: Record<ProposableKind, GlyphName> = {
  Workflow: 'workflows',
  Agent: 'agents',
  Hire: 'agents',
  Skill: 'skills',
  McpServer: 'mcp',
  Factory: 'factory',
  LibraryAdd: 'library',
  Role: 'roles',
  RoleBinding: 'roles',
};

/** The small label type of a chip's marks. */
const MARK = 'text-label-small font-semibold tracking-[0.1em] uppercase';

/** The words a chip says for an object a proposal makes or removes, in place of counts. */
const VERB_MARK: Partial<Record<ChangeVerb, string>> = { create: 'NEW', delete: 'REMOVED' };

/**
 * One object a proposal touches, in a cut tag with a hairline edge: the kind's own glyph, the name, the lines added and removed with
 * their five squares (an update given `counts`), NEW or REMOVED where the object is made or removed, and WIDENS where it widens access,
 * yellow while the proposal waits on the person and grey after (`widensHue`), NARROWS in grey. It reads no api: its counts are given.
 * @param props.kind The kind of the object, drawn as its glyph and said aloud.
 * @param props.name The object's name.
 * @param props.phase The proposal's phase, which colours WIDENS.
 * @param props.verb What the proposal does to the object (an update by default).
 * @param props.access What the change does to access (the same by default).
 * @param props.counts The lines added and removed, where the update has them.
 */
export function ObjectChip({
  kind,
  name,
  phase,
  verb = 'update',
  access = 'same',
  counts,
}: {
  kind: ProposableKind;
  name: string;
  phase: ProposalPhase;
  verb?: ChangeVerb;
  access?: AccessChange;
  counts?: { added: number; removed: number };
}) {
  const hue = widensHue(phase);
  return (
    <CutTag edge>
      <span
        data-object-chip
        className="inline-flex h-7 items-center gap-[7px] bg-surface-container-highest pr-3 pl-2 whitespace-nowrap text-on-surface"
      >
        <span className="inline-flex text-on-surface-variant">
          <Glyph name={KIND_GLYPH[kind]} size={15} />
          <span className="sr-only">{kind} </span>
        </span>
        <span className="font-mono text-body-small">{name}</span>
        {VERB_MARK[verb] && <span className={cn(MARK, 'text-on-surface-variant')}>{VERB_MARK[verb]}</span>}
        {verb === 'update' && counts && (
          <span className="inline-flex items-center gap-1.5 text-label-small">
            <DiffCount added={counts.added} removed={counts.removed} />
            <DiffSquares added={counts.added} removed={counts.removed} />
          </span>
        )}
        {access === 'widens' && (
          <span data-widens data-meaning={hue} className={cn(MARK, 'inline-flex items-center gap-1 pl-[7px] relative', ink[hue])}>
            <span aria-hidden="true" className="absolute top-0 bottom-0 left-0 w-px bg-outline-variant" />
            <ShieldAlert size={13} aria-hidden="true" />
            WIDENS
          </span>
        )}
        {access === 'narrows' && (
          <span data-narrows className={cn(MARK, 'relative pl-[7px] text-on-surface-variant')}>
            <span aria-hidden="true" className="absolute top-0 bottom-0 left-0 w-px bg-outline-variant" />
            NARROWS
          </span>
        )}
      </span>
    </CutTag>
  );
}
