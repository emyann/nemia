/**
 * How an upgrade's conflict is resolved (`contracts/resolution.contract.ts`): by a proposal of the object that holds its file in the
 * factory's tree, its owner — a Workflow, an Agent, a Skill, a Hire or the Factory itself — or, where no object holds it, by the person's
 * choice (`resolvedBy`); what the proposal recorded for an owner is to the factory controller's pass, by its phase now (`resolutionOf`);
 * an owner as the key `resolutions.json` and the pass's maps name it (`ownerKey`, `ownerOfKey`); a conflict's address as the segments of
 * its path and its key (`segmentsOf`, `keyOf`), and each conflict's owner by it (`conflictOwners`); and the template's render with a taken
 * owner's files given the tree's, so the merge keeps the tree's copy of what the applied proposal wrote (`takenFromTree`); and the lines
 * that resolve again the conflicts a proposal resolves, once it cannot apply (`resolvedAgain`). Pure.
 */
import type { ProposalPhase } from 'objects';
import type {
  ResolutionKind,
  ResolutionOf,
  ResolutionOwner,
  ResolvedBy,
  UpgradeResolution,
} from '../../../contracts/resolution.contract.ts';
import { textIn } from '../../folder/folder.ts';
import { bothText, isJsonObject, type Choice, type Conflict, type TreeFile } from './merge.ts';

/** The folders beside the workflows in a tree's `workflows/` that hold no workflow: its agents, its skills, the carried files. */
const HELD_FOLDERS: readonly string[] = ['agents', 'skills', 'carried'];

/** The wiring's file, at the tree's root. */
export const WIRING_FILE = 'factory.json';

/** The key of the wiring that holds the hires, each `<workflow>/<step>` under it. */
const HIRES = 'hires.';

/** The endings of the files of an agent, which its proposal carries: its own, its result schema's and its two views'. */
const AGENT_ENDINGS: readonly string[] = ['.md', '.schema.json', '.view.json', '.gate-view.json'];

/**
 * The agent whose file `file`, directly in the agents' folder, is: `<agent>.md`, `<agent>.schema.json`, `<agent>.view.json` or
 * `<agent>.gate-view.json`; none for another.
 */
const agentOfFile = (file: string) => {
  const end = AGENT_ENDINGS.find((one) => file.endsWith(one));
  return end !== undefined && file.length > end.length ? file.slice(0, -end.length) : null;
};

/** The hire a key of the wiring names, `<workflow>.<step>` for `hires.<workflow>/<step>`; none for another key. */
const hireOfKey = (key: string | null) => {
  if (key === null || !key.startsWith(HIRES)) return null;
  const step = key.slice(HIRES.length);
  const cut = step.indexOf('/');
  return cut > 0 && cut < step.length - 1 ? step.slice(0, cut) + '.' + step.slice(cut).slice(1) : null;
};

/**
 * The object whose proposal resolves a conflict, by its path's segments, the key after its `#` (null where it has none), whether every
 * side of its file is text, and the factory's name: a file directly in a workflow's folder by that Workflow; an agent's file, its
 * result schema or one of its views by that Agent; a file of a skill's folder at any depth by that Skill; a step's hire of the wiring by
 * that Hire; the rules and the instruction by the Factory. Null, the person's choice, for a file that is not text, a carried file, the
 * wiring's other keys or the wiring whole, a file nested deeper in a workflow's folder, and any other.
 * @param segments The segments of the conflict's path in the tree.
 * @param key The key after the address's `#`, or null where it has none.
 * @param text Whether every side of the conflict's file is text.
 * @param factory The factory's name, the Factory owner's.
 * @public
 */
export const resolvedBy: ResolvedBy = (segments, key, text, factory) => {
  if (!text) return null;
  return segments.length === 1 ? rootOwner(segments[0] ?? '', key, factory) : workflowsOwner(segments);
};

/**
 * The owner of a file at the tree's root, `top`, its key `key`: the rules and the instruction by the Factory, a hire of the wiring by its
 * Hire.
 */
const rootOwner = (top: string, key: string | null, factory: string) => {
  if (top === 'RULES.md' || top === 'NEMIA.md') return { kind: 'Factory', name: factory } satisfies ResolutionOwner | null;
  const hire = top === WIRING_FILE ? hireOfKey(key) : null;
  return (hire === null ? null : { kind: 'Hire', name: hire }) satisfies ResolutionOwner | null;
};

/** The owner of a file under the tree's `workflows/`, by its path's segments: a Workflow, an Agent, a Skill, or none. */
const workflowsOwner = (segments: readonly string[]) => {
  const [top, folder, file] = segments;
  if (top !== 'workflows' || folder === undefined) return null;
  if (folder === 'skills')
    return (segments.length >= 4 && file !== undefined ? { kind: 'Skill', name: file } : null) satisfies ResolutionOwner | null;
  if (segments.length !== 3 || file === undefined) return null;
  if (folder === 'agents') {
    const agent = agentOfFile(file);
    return (agent === null ? null : { kind: 'Agent', name: agent }) satisfies ResolutionOwner | null;
  }
  return (HELD_FOLDERS.includes(folder) ? null : { kind: 'Workflow', name: folder }) satisfies ResolutionOwner | null;
};

/** What an owner's conflicts are to the pass, by the phase of the proposal recorded for it, or `gone` where it is not there. */
const RESOLUTION_OF: Readonly<Record<ProposalPhase | 'gone', UpgradeResolution>> = {
  waiting: 'proposed',
  approved: 'proposed',
  applying: 'proposed',
  applied: 'taken',
  declined: 'refused',
  stale: 'refused',
  dropped: 'refused',
  failed: 'refused',
  gone: 'refused',
};

/**
 * What an owner's conflicts are to the pass, by the proposal recorded for it as it is now: `taken` once it applied; `proposed` while it
 * waits or, approved, is still to apply; `refused` once it ended without applying, or is gone; `unresolved` where none is named.
 * @param proposal The proposal recorded for the owner, by its phase now, or undefined where none is named.
 */
export const resolutionOf: ResolutionOf = (proposal) => (proposal === undefined ? 'unresolved' : RESOLUTION_OF[proposal.phase]);

/** The kinds an owner is, as a key names them. */
const KINDS: readonly ResolutionKind[] = ['Workflow', 'Agent', 'Skill', 'Hire', 'Factory'];

/**
 * An owner as one string, `<Kind>/<name>`: the key `resolutions.json` names its proposal by, and the pass's maps key it by.
 * @param owner The owner: its kind and its name.
 */
export const ownerKey = (owner: ResolutionOwner) => `${owner.kind}/${owner.name}`;

/**
 * The owner a key names: `<Kind>/<name>`; a bare name, as `resolutions.json` named a workflow's before any other kind had one, a
 * Workflow.
 * @param key The key, `<Kind>/<name>` or a bare workflow's name.
 */
export const ownerOfKey = (key: string) => {
  const cut = key.indexOf('/');
  const kind = KINDS.find((k) => k === key.slice(0, cut));
  return (cut > 0 && kind !== undefined ? { kind, name: key.slice(cut + 1) } : { kind: 'Workflow', name: key }) satisfies ResolutionOwner;
};

/**
 * The segments of the path a conflict's address names: its `#<key>` or `:<a>-<b>` cut off, split at each `/`.
 * @param at The conflict's address.
 */
export const segmentsOf = (at: string) => at.replace(/(#.*|:\d+-\d+)$/, '').split('/');

/**
 * The key a conflict's address names after its `#`, null where it names none.
 * @param at The conflict's address.
 */
const keyOf = (at: string) => {
  const cut = at.indexOf('#');
  return cut < 0 ? null : at.slice(cut + 1);
};

/**
 * Whether every side of a file that is there holds text (`textIn`).
 * @param sides Each side's file, undefined where that side has none.
 */
const allText = (...sides: readonly (TreeFile | undefined)[]) => sides.every((side) => side === undefined || textIn(side.bytes) !== null);

/**
 * The key of the owner of a whole file of the tree, at the path `at`, where one owns it whole; the wiring, which a Hire owns by a key,
 * none.
 */
const fileOwnerKey = (at: string, factory: string) => {
  const owner = resolvedBy(at.split('/'), null, true, factory);
  return owner === null ? null : ownerKey(owner);
};

/** The wiring's text read as JSON, or none where it does not read as an object. */
const wiringOf = (file: TreeFile | undefined) => {
  const text = file === undefined ? null : textIn(file.bytes);
  if (text === null) return null;
  try {
    const value: unknown = JSON.parse(text);
    return isJsonObject(value) ? value : null;
  } catch {
    return null;
  }
};

/** A record under `key` of `value`, or none. */
const recordAt = (value: Record<string, unknown> | null, key: string) => {
  const at = value?.[key];
  return typeof at === 'object' && at !== null && !Array.isArray(at) ? (at as Record<string, unknown>) : undefined;
};

/**
 * The render's wiring `theirs` with each taken hire's value given the tree's `ours` holds, `hires.<workflow>/<step>`: removed where the
 * tree has none. The render's file as it was where no hire is taken, or either side does not read as JSON.
 */
function hiresTaken(theirs: TreeFile, ours: TreeFile | undefined, hires: readonly string[]) {
  const render = wiringOf(theirs);
  const tree = wiringOf(ours);
  if (hires.length === 0 || render === null || (ours !== undefined && tree === null)) return theirs;
  const given = { ...recordAt(render, 'hires') };
  const mine = recordAt(tree, 'hires') ?? {};
  for (const hire of hires) {
    const cut = hire.indexOf('.');
    const step = `${hire.slice(0, cut)}/${hire.slice(cut + 1)}`;
    if (step in mine) given[step] = mine[step];
    else delete given[step];
  }
  const text = `${JSON.stringify({ ...render, hires: given }, null, 2)}\n`;
  return { ...theirs, bytes: Buffer.from(text) };
}

/**
 * The template's render `theirs` with each text file of the owners `owners` (by `ownerKey`) whose resolution applied given the tree's
 * file `ours` holds at its path: dropped where the tree has none, added where only the tree has it — a Workflow's files directly in its
 * folder, an Agent's `.md`, `.schema.json`, `.view.json` and `.gate-view.json`, a Skill's folder at any depth, the Factory's rules and
 * instruction — and a Hire's one key of the wiring given the tree's value (`hiresTaken`). A file of another owner, a carried file, or one
 * that is not text on either side, is left as the render has it. For the merge alone: the base is still replaced by the true render.
 * @param theirs The files of the template's render.
 * @param ours The files of the factory's tree now.
 * @param owners The keys of the owners whose resolution applied (`ownerKey`).
 * @param factory The factory's name, the Factory owner's.
 */
export function takenFromTree(theirs: readonly TreeFile[], ours: readonly TreeFile[], owners: Iterable<string>, factory: string) {
  const taken = new Set(owners);
  const isTaken = (at: string) => {
    const key = fileOwnerKey(at, factory);
    return key !== null && taken.has(key);
  };
  const hires = [...taken].map(ownerOfKey).flatMap((owner) => (owner.kind === 'Hire' ? [owner.name] : []));
  const tree = new Map(ours.map((file) => [file.path, file]));
  const render = new Map(theirs.map((file) => [file.path, file]));
  const out: TreeFile[] = [];
  for (const file of theirs) {
    const mine = tree.get(file.path);
    if (file.path === WIRING_FILE) out.push(hiresTaken(file, mine, hires));
    else if (!isTaken(file.path) || !allText(file, mine)) out.push(file);
    else if (mine !== undefined) out.push(mine);
  }
  for (const file of ours) if (!render.has(file.path) && isTaken(file.path) && allText(file)) out.push(file);
  return out.sort((a, b) => (a.path < b.path ? -1 : a.path > b.path ? 1 : 0));
}

/**
 * The owner whose proposal resolves each of `conflicts` (`resolvedBy`), by its address, as its key (`ownerKey`), read against the three
 * trees its merge was made of, a side being text where every one of them that holds its file holds text, in the factory `factory`; a
 * conflict the person's choice resolves is left out.
 * @param conflicts The merge's conflicts.
 * @param factory The factory's name, the Factory owner's.
 * @param trees The files of each tree the merge was made of: the base, ours and theirs.
 */
export function conflictOwners(conflicts: readonly Conflict[], factory: string, ...trees: readonly (readonly TreeFile[])[]) {
  const indexed = trees.map((files) => new Map(files.map((file) => [file.path, file])));
  const owners = new Map<string, string>();
  for (const { at } of conflicts) {
    const segments = segmentsOf(at);
    if (segments.some((segment) => segment.length === 0)) continue;
    const file = segments.join('/');
    const owner = resolvedBy(segments, keyOf(at), allText(...indexed.map((index) => index.get(file))), factory);
    if (owner !== null) owners.set(at, ownerKey(owner));
  }
  return owners;
}

/** What proposes again an owner whose proposal cannot apply: the owner as a person reads it, and the one line that does. */
export type ResolvedAgain = { readonly owner: string; readonly lines: readonly string[] };

/**
 * The line that gives the conflict `at` of the factory `factory` the choice it already has, which proposes its owner again where each of
 * the owner's conflicts has one: `--ours`, `--theirs`, `--both` where the text kept is what both sides compose, or `--file <path>` for
 * text of the person's own.
 * @param factory The factory's name.
 * @param conflict The conflict, its three sides whole.
 * @param choice The choice kept for it.
 */
export function keptChoiceLine(factory: string, conflict: Conflict, choice: Choice) {
  const words = typeof choice === 'string' ? `--${choice}` : choice.text === bothText(conflict) ? '--both' : '--file <path>';
  return `nemia factory resolve ${factory} '${conflict.at}' ${words}`;
}

/**
 * The line that proposes again, in the factory `factory`, the owner whose resolution is the proposal `proposal`, where `proposals` (by
 * owner key, as `resolutions.json` records them) names it: where each conflict of that owner has a choice that holds (`choices`), its first
 * given its choice again (`keptChoiceLine`), which proposes the owner from every kept choice; no line where one does not. None where no
 * owner's resolution is that proposal.
 * @param factory The factory's name.
 * @param proposal The name of the proposal that cannot apply.
 * @param proposals The proposal recorded for each owner, by owner key.
 * @param choices The person's choice for each conflict that still holds, by its address.
 * @param conflicts Each conflict the merge has now; the line is given only where each of the owner's has a choice.
 */
export function resolvedAgain(
  factory: string,
  proposal: string,
  proposals: Readonly<Record<string, string>>,
  choices: Readonly<Record<string, Choice>>,
  conflicts: readonly Conflict[],
) {
  const recorded = Object.entries(proposals).find(([, name]) => name === proposal);
  if (recorded === undefined) return undefined;
  const owner = ownerOfKey(recorded[0]);
  const key = ownerKey(owner);
  const own = conflicts.filter(({ at }) => {
    const of = resolvedBy(segmentsOf(at), keyOf(at), true, factory);
    return of !== null && ownerKey(of) === key;
  });
  const [first] = own.every(({ at }) => Object.hasOwn(choices, at)) ? own.sort((a, b) => (a.at < b.at ? -1 : 1)) : [];
  const choice = first === undefined ? undefined : choices[first.at];
  return {
    owner: `the ${owner.kind} ${owner.name}`,
    lines: first === undefined || choice === undefined ? [] : [keptChoiceLine(factory, first, choice)],
  };
}
