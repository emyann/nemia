/**
 * What the preview of an upgrade and its filing answer beside the merge, each part left out where it has nothing to say: that a person
 * alone files it, the wall the machine lacks, the add-ons it changes, the files it renames in, the starts it suggests, what it installs
 * and what it breaks. Nothing is read or written: each says what it is handed.
 */
import type { Factory } from '../factory.ts';
import type { AddOnMove } from '../applied/packages.ts';
import { mergeBreaks } from '../applied/applied.verb.ts';
import { programsOf, type Entry } from '../applied/applied.store.ts';
import type { RenderedAt } from '../applied/rendered.verb.ts';
import type { Unwalled } from './declared.verb.ts';
import { installedBy, installsNothing } from './installed.ts';
import { movesPersonOnly } from './person-asked.ts';
import { compose, type TreeMerge } from './index.ts';
import { suggestedBy } from './suggested.ts';

/**
 * What a plan says where it is a person's alone: left out where it is not.
 * @param personOnly Whether only a person files it.
 */
export const personSaid = (personOnly: boolean) => (personOnly ? { personOnly: true as const } : {});

/**
 * What an upgrade says of a machine with no wall, as its answers say it: left out where there is nothing to say.
 * @param unwalled What the machine lacks; undefined where it lacks nothing.
 */
export const unwalledSaid = (unwalled: Unwalled | undefined) => (unwalled === undefined ? {} : { unwalled });

/**
 * The add-ons an upgrade changes, as its answers say them: left out where it changes none.
 * @param moves How the add-ons change.
 */
export const movesSaid = (moves: readonly AddOnMove[]) => (moves.length ? { addOns: moves } : {});

/**
 * What the workflows an upgrade brings suggest starts them, as its answers say them: left out where none suggests any.
 * @param base The files of the base.
 * @param now The files of the render.
 * @param accepts The starts the factory accepted.
 */
export const suggestsSaid = (base: readonly Entry[], now: readonly Entry[], accepts: readonly string[]) => {
  const suggests = suggestedBy(base, now, accepts);
  return suggests.length ? { suggests } : {};
};

/**
 * What an upgrade installs beyond what the factory had, as its preview says it for the person to approve: left out where it installs
 * nothing new.
 * @param factory The factory as it is.
 * @param base The files of the base.
 * @param render The template rendered at the version wanted.
 */
export const installsSaid = (factory: Factory, base: readonly Entry[], render: RenderedAt) => {
  const programs = { before: programsOf(base), now: programsOf(render.entries) };
  const installs = installedBy(base, render.entries, render.hires, { before: factory.settings ?? {}, now: render.params }, programs);
  return installsNothing(installs) ? {} : { installs };
};

/**
 * What a hand-made factory's takeover by `render` says it installs, with `personOnly` where only a person takes it over
 * (`movesPersonOnly`). All the template brings counts as new, a tree already there too: that is the same render, left by a takeover
 * stopped half way.
 * @param factory The factory as it is.
 * @param render The template rendered with its settings.
 */
export const takeoverSaid = (factory: Factory, render: RenderedAt) => {
  const said = installsSaid(factory, [], render);
  return { ...said, ...personSaid(movesPersonOnly([], [], said.installs)) };
};

/**
 * What the upgrade's clean merge would break once written, a line each, as the pass would hold it (`MergeBreaks`): left out where the
 * merge leaves a conflict, which the person settles first, and where it breaks nothing.
 * @param factory The factory's name.
 * @param merge The upgrade's merge.
 * @param ours The files of the tree now.
 * @param render The template rendered at the version wanted.
 */
export const breaksSaid = (factory: string, merge: TreeMerge, ours: readonly Entry[], render: RenderedAt) => {
  if (merge.conflicts.length) return {};
  const composed = compose(merge, {});
  if ('pending' in composed) return {};
  const breaks = mergeBreaks(factory, composed.entries, ours, render);
  return breaks.length ? { breaks } : {};
};

/**
 * The tree's files in which an upgrade rewrites a program's old name, as its preview says them: left out where it rewrites none.
 * @param rewrites Their paths.
 */
export const rewritesSaid = (rewrites: readonly string[]) => (rewrites.length ? { rewrites } : {});
