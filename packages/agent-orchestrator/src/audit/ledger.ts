/**
 * The factory ledger's pure core: what each file of a factory's definitions held when Nemia last wrote them or last looked, against what
 * it holds now. What happened to a file (`fileChange`) and what a look does (`ledgerTurn`) are proved by
 * `contracts/outside-edit.contract.ts`; beside them, the definition a file belongs to (`definitionOf`) and the entries the files
 * changed outside Nemia make, one for each definition (`outsideEditsOf`).
 */
import type { AuditObjectRef, OutsideEdit, OutsideEditFile } from 'objects';
import type { FileChangeOf, LedgerTurnOf } from '../../contracts/outside-edit.contract.ts';
import { AGENTS_FOLDER, HOME_FOLDER, SKILLS_FOLDER } from '../step/step.ts';
import { firstPiece } from '../piece/piece.ts';
import { patchOf } from '../line-diff/index.ts';

/** What a file of a factory's definitions holds: its path in the factory's folder, with `/`, the digest of its bytes, and its text. */
export type LedgerFile = { readonly path: string; readonly digest: string; readonly text: string | null };

/** A file that differs from what the ledger holds, its text on each side: null where there is none to show. */
export type ChangedFile = {
  readonly path: string;
  readonly change: OutsideEditFile['change'];
  readonly was: string | null;
  readonly now: string | null;
};

/**
 * What happened to a file since the ledger was written: null where it holds the same.
 * @param held The digest the ledger holds, null for none.
 * @param now The digest of the file, null where it is not there.
 */
export const fileChange: FileChangeOf = (held, now) =>
  held === now ? null : held === null ? 'added' : now === null ? 'removed' : 'changed';

/**
 * What a look at a factory's files does, as the ledger and the files stand: record the edits made outside, take the files as they are, or
 * leave both.
 * @param look Who looks, what the ledger holds of the factory, and whether its files differ and have been still.
 */
export const ledgerTurn: LedgerTurnOf = (look) => {
  if (look.writing) return 'leave';
  if (!look.known || look.abandoned) return 'take';
  if (!look.differs) return 'leave';
  return look.by === 'writer' || look.stillFor >= look.stillAsked ? 'report' : 'leave';
};

/** Where a factory's tree holds its workflows, their agents and their skills. */
const WORKFLOWS = 'tree/workflows/';

/** The skill of a factory's home the file `file` is in, or undefined: its home holds them in the folder of a harness, whichever it is. */
const homeSkillOf = (file: string) => {
  const [tree, home, , skills, skill, ...rest] = file.split('/');
  return tree === 'tree' && home === HOME_FOLDER && skills === SKILLS_FOLDER && rest.length > 0 ? skill : undefined;
};

/**
 * The definition a factory's file belongs to, as the audit log names it: an agent (its file, or one beside it that opens with its name), a
 * skill of the factory or of its home, a workflow (a folder with markdown in it), else the factory itself.
 * @param factory The factory's name.
 * @param file The file's path in the factory's folder.
 * @param all Every path the ledger or the disk holds for the factory: what tells a workflow and an agent from another folder or file.
 */
export function definitionOf(factory: string, file: string, all: readonly string[]) {
  const itself = { resource: 'factories', name: factory } satisfies AuditObjectRef as AuditObjectRef;
  const of = (resource: string, name: string) => ({ resource, namespace: factory, name }) satisfies AuditObjectRef as AuditObjectRef;
  const homeSkill = homeSkillOf(file);
  if (homeSkill !== undefined) return of('skills', homeSkill);
  if (!file.startsWith(WORKFLOWS)) return itself;
  const [holder = '', name = '', ...rest] = file.slice(WORKFLOWS.length).split('/');
  if (holder === AGENTS_FOLDER) {
    const agent = firstPiece(name, '.');
    return all.includes(`${WORKFLOWS}${AGENTS_FOLDER}/${agent}.md`) ? of('agents', agent) : itself;
  }
  if (holder === SKILLS_FOLDER) return rest.length ? of('skills', name) : itself;
  const steps = `${WORKFLOWS}${holder}/`;
  const isWorkflow = name !== '' && all.some((at) => at.startsWith(steps) && at.endsWith('.md') && !at.slice(steps.length).includes('/'));
  return isWorkflow ? of('workflows', holder) : itself;
}

/** How many files of one entry are given a diff; the others are listed with what happened to them. */
const DIFFED_MOST = 20;

/** A changed file as an entry says it, with its diff where `diffed` and both sides are text. */
const fileSaid = ({ path, change, was, now }: ChangedFile, diffed: boolean) => {
  const readable = (change === 'added' || was !== null) && (change === 'removed' || now !== null);
  const patch = diffed && readable ? patchOf(was ?? '', now ?? '') : null;
  if (patch === null) return { path, change } satisfies OutsideEditFile;
  const { added, removed, diff, cut } = patch;
  return { path, change, added, removed, diff, ...(cut ? { cut } : {}) } satisfies OutsideEditFile;
};

/**
 * The entries of the files changed outside Nemia: one for each definition they belong to, each naming its files by path.
 * @param edit The factory, the files that changed, every path the ledger or the disk holds, when they were noticed, and what makes an id.
 */
export function outsideEditsOf(edit: {
  readonly factory: string;
  readonly changed: readonly ChangedFile[];
  readonly all: readonly string[];
  readonly at: string;
  readonly id: () => string;
}) {
  const byDefinition = new Map<string, { objectRef: AuditObjectRef; files: ChangedFile[] }>();
  for (const file of [...edit.changed].sort((a, b) => (a.path < b.path ? -1 : 1))) {
    const objectRef = definitionOf(edit.factory, file.path, edit.all);
    const key = `${objectRef.resource}/${objectRef.name}`;
    const entry = byDefinition.get(key) ?? { objectRef, files: [] };
    entry.files.push(file);
    byDefinition.set(key, entry);
  }
  return [...byDefinition.values()].map(
    ({ objectRef, files }) =>
      ({
        auditID: edit.id(),
        noticedTimestamp: edit.at,
        origin: 'outside',
        objectRef,
        files: files.map((file, i) => fileSaid(file, i < DIFFED_MOST)),
      }) satisfies OutsideEdit,
  );
}
