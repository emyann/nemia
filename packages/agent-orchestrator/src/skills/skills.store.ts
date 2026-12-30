/**
 * What the board's skill picker and skill page read and write: one skill folder read (`skillRead`), the skills an agent gives, each read
 * where a start finds it (`givenSkills`), the skill folders of a folder of skills (`skillFolders`), the first of several that has a skill
 * (`skillDirIn`), a SKILL.md's text (`skillText`), the other text files of its folder (`skillOthers`); a skill copied whole from another
 * folder of skills (`copySkill`), and a skill made or changed (`writeSkill`), each write refused as `NotFound`, `Conflict` or `Invalid`.
 *
 * Beneath the verbs, beside `record.store.ts`: it imports neither the engine nor a verb, and `runner.ts` re-exports it. A run
 * is changed by none of it: it froze its folder, and its agents' skills, at `nemia start`.
 */
import fs from 'node:fs';
import path from 'node:path';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { AGENTS_FOLDER, SKILLS_FOLDER, WorkflowError } from '../step/step.ts';
import { linkRefusal, textIn } from '../folder/folder.ts';
import { skillNameRefusal, skillTurnCost, type SkillCost, type SkillsFound } from '../agents/agents.ts';
import { skillEntryOf, skillFilesRefusal, renderSkill, withPreload, type AgentSkill, type SkillDraft, type SkillOther } from './skills.ts';
import { skillFiles, skillLinkRefusal, skillVersion } from './read.store.ts';
import type { VersionRefused } from '../folder/folder.ts';
import { isWorkflowsHolderAt } from '../folder/write.store.ts';
import { NO_KNOWN, type Known } from '../folder/known.store.ts';
import { definitionVersionRefusal, type DefinitionThere } from '../agents/agents.ts';
import { AlreadyExists, Conflict, NotFound } from '../refusal/refusal.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';

/** One skill folder read now: its card entry, or null with `error` saying why no agent can be given it; and what it costs a turn. */
export type SkillRead = {
  entry: AgentSkill | null;
  error: string | null;
  /** Whether it is loaded every turn, whole (`preload: true`), rather than named for the session to load. */
  preload: boolean;
  /** What it costs a turn, about (`skillTurnCost`); null when its SKILL.md cannot be read. */
  cost: SkillCost | null;
};

/**
 * The skill `name` whose folder is `dir`, read now. A link in it that is not followed is refused unread (`skillLinkRefusal`): any link
 * of the store's library or a team's own folder, and one of a checkout's own skills whose target leaves the checkout, where a
 * link that stays inside is read through. A SKILL.md that cannot be read says why; one the card reader refuses (`skillEntryOf`) has its
 * refusal as `error`, and its cost all the same.
 * @param name The skill's name.
 * @param dir The skill's folder.
 */
export function skillRead(name: string, dir: string) {
  const file = path.join(dir, 'SKILL.md');
  const none: SkillRead = { entry: null, error: null, preload: false, cost: null };
  const linked = skillLinkRefusal(dir);
  if (linked) return { ...none, error: linked.message };
  let text: string;
  try {
    text = fileReads.readFileSync(file, 'utf8');
  } catch (err) {
    return { ...none, error: `${file} cannot be read (${err instanceof Error ? err.message : String(err)}).` };
  }
  return skillTextRead(name, file, text);
}

/**
 * A skill read from its SKILL.md's text: the card entry, or the refusal the card reader gives, and what it costs a turn.
 * @param name The skill's name.
 * @param file The SKILL.md's path, as the entry names it.
 * @param text What the SKILL.md holds.
 */
export function skillTextRead(name: string, file: string, text: string) {
  const none: SkillRead = { entry: null, error: null, preload: false, cost: null };
  const cost = skillTurnCost(name, text);
  try {
    return { ...none, entry: skillEntryOf(file, name, text), preload: cost.preload, cost } satisfies SkillRead;
  } catch (err) {
    return { ...none, error: err instanceof Error ? err.message : String(err), preload: cost.preload, cost } satisfies SkillRead;
  }
}

/**
 * The skills `skills` an agent gives, one each in its order, each found where a start finds it (`found`, the agent's `skillsFor`) and read
 * there (`skillRead`). A name two folders of one place have is the package's refusal; a name no folder has, the refusal its card states.
 * @param skills The names the agent's `skills:` gives, in its order.
 * @param found Where a start finds skills (`skillsFor`).
 */
export function givenSkills(skills: readonly string[], found: SkillsFound) {
  return skills.map((name) => {
    const at = found.at.get(name);
    const none = { name, dir: null, entry: null, preload: false, cost: null };
    if (at instanceof WorkflowError) return { ...none, error: at.message };
    if (at === undefined) return { ...none, error: `No skills folder has \`${name}\` — looked in ${found.looked.join(', ')}.` };
    return { name, dir: at, ...skillRead(name, at) };
  });
}

/**
 * The skill folders of the folder of skills `dir` by name, sorted, each a folder holding a SKILL.md, as `skillsFor` reads one. None for a
 * folder that cannot be read.
 * @param dir The folder of skills.
 */
export function skillFolders(dir: string) {
  let names: string[];
  try {
    names = fileReads.readdirSync(dir).sort();
  } catch {
    return [];
  }
  return names.filter((name) => fileReads.statSync(path.join(dir, name, 'SKILL.md'), { throwIfNoEntry: false })?.isFile());
}

/**
 * The folder of the skill `name` in the first of the folders of skills `roots` where `<name>/SKILL.md` is there, or null where none has
 * it.
 * @param roots The folders of skills, looked in in their order.
 * @param name The skill's name.
 */
export function skillDirIn(roots: readonly string[], name: string) {
  const dir = roots
    .map((root) => path.join(root, name))
    .find((at) => fileReads.lstatSync(path.join(at, 'SKILL.md'), { throwIfNoEntry: false }));
  return dir ?? null;
}

/**
 * The text of the SKILL.md in the skill folder `dir`, or empty where it cannot be read or a link in the skill is refused, unread
 * (`skillLinkRefusal`): `skillRead` says why.
 * @param dir The skill's folder.
 */
export function skillText(dir: string) {
  if (skillLinkRefusal(dir)) return '';
  try {
    return fileReads.readFileSync(path.join(dir, 'SKILL.md'), 'utf8');
  } catch {
    return '';
  }
}

/**
 * The other text files of the skill folder `dir`: each file of it but its SKILL.md, at any depth, by its path in it with `/`, sorted, read
 * as `skillFiles` reads a skill; a file that is not text (`textIn`) — a picture — or does not read is never one. None where a link in the
 * skill is refused (`skillLinkRefusal`, which `skillRead` says) or no folder is there.
 * @param dir The skill's folder.
 */
export function skillOthers(dir: string) {
  if (skillLinkRefusal(dir)) return [] satisfies SkillOther[];
  let files: ReturnType<typeof skillFiles>;
  try {
    files = skillFiles(dir);
  } catch {
    return [] satisfies SkillOther[];
  }
  return files.flatMap((file) => {
    if ('refused' in file || file.path === 'SKILL.md') return [];
    let bytes: Uint8Array;
    try {
      bytes = fileReads.readFileSync(file.real);
    } catch {
      return [];
    }
    const text = textIn(bytes);
    return text === null ? [] : [{ path: file.path.split(path.sep).join('/'), text }];
  }) satisfies SkillOther[];
}

/**
 * The text files of the skill folder `dir` but its SKILL.md, each a regular file of its own at any depth, by its path in it with `/`: what
 * a write that gives a skill's files replaces. A link, and a file that is not text or does not read, is never one.
 */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- it returns its own call, whose type inference cannot give
function ownTextFiles(dir: string, under = ''): string[] {
  let entries: fs.Dirent[];
  try {
    entries = fs.readdirSync(path.join(dir, under), { withFileTypes: true });
  } catch {
    return [];
  }
  return entries.flatMap((entry) => {
    const file = under === '' ? entry.name : `${under}/${entry.name}`;
    if (entry.isDirectory()) return ownTextFiles(dir, file);
    if (!entry.isFile() || file === 'SKILL.md') return [];
    try {
      return textIn(fs.readFileSync(path.join(dir, file))) === null ? [] : [file];
    } catch {
      return [];
    }
  });
}

/**
 * Why the files `files` cannot be written into the skill folder `dir`, or undefined where they can: a folder on the way to one, or the
 * file itself, that is a link, which a write would follow out of the skill, or a file where a folder is needed.
 */
function filesPlaceRefusal(dir: string, files: readonly SkillOther[] = []) {
  for (const { path: file } of files) {
    const parts = file.split('/');
    for (const [i] of parts.entries()) {
      const at = path.join(dir, ...parts.slice(0, i + 1));
      const there = fs.lstatSync(at, { throwIfNoEntry: false });
      if (there?.isSymbolicLink())
        return linkRefusal(
          at,
          "a skill's files are its own, and a write would follow the link. Remove it by hand, or give the file elsewhere.",
        );
      if (there !== undefined && i < parts.length - 1 && !there.isDirectory())
        return `${at} is a file, and ${file} is written in it as a folder: give the file elsewhere, or remove ${at} in the same write.`;
    }
  }
  return undefined;
}

/**
 * The files `files` written into the skill folder `dir` as its whole set of other text files: each given written (its folders made), but
 * one that already holds its text, and each text file of the folder's own not given removed (`ownTextFiles`), with a folder it leaves
 * empty. A file that is not text, and a link, are left. The paths given, sorted; none, and nothing touched, where no files are given.
 */
function filesWritten(dir: string, files: readonly SkillOther[] | undefined) {
  if (files === undefined) return [] satisfies string[];
  const given = new Set(files.map((file) => file.path));
  const dropped = ownTextFiles(dir).filter((file) => !given.has(file));
  for (const { path: file, text } of files) {
    const at = path.join(dir, ...file.split('/'));
    if (fs.existsSync(at) && fs.readFileSync(at, 'utf8') === text) continue;
    fs.mkdirSync(path.dirname(at), { recursive: true });
    writeWhole(at, text);
  }
  for (const file of dropped) {
    fs.rmSync(path.join(dir, ...file.split('/')));
    for (let up = path.dirname(path.join(dir, ...file.split('/'))); up !== dir && fs.readdirSync(up).length === 0; up = path.dirname(up))
      fs.rmdirSync(up);
  }
  return [...given].sort() satisfies string[];
}

/** The paths of the other text files a write gives, sorted: those `filesWritten` answers, none where none are given. */
const filesGiven = (files: readonly SkillOther[] | undefined) => [...new Set((files ?? []).map((file) => file.path))].sort();

/** What `copySkill` did: the skill's folder where it now is, and its files by their path in it. */
export type SkillCopied = { dir: string; name: string; written: string[] };

/**
 * Whether the skill `name` is in the folder of skills `at` already, refusing a copy onto it: `Conflict` where it holds another version than
 * `over`, the one the copy replaces, and `AlreadyExists` where no `over` is given.
 * @param name The skill's name.
 * @param at The folder of skills copied into.
 * @param over The version the copy replaces, none to replace nothing.
 */
function copyOverRefused(name: string, at: string, over: string | undefined) {
  const there = fs.lstatSync(path.join(at, name), { throwIfNoEntry: false });
  if (there && over !== undefined && skillVersion(path.join(at, name)) !== over)
    refuseSkill(
      name,
      `${SKILLS_FOLDER}/${name} changed since it was read, in ${at}: read it again, and update it from the version it holds now.`,
      Conflict,
    );
  if (there && over === undefined)
    refuseSkill(
      name,
      `${SKILLS_FOLDER}/${name} is there already, in ${at}, and a copy would write over it. Give it as it is, remove that folder first, or, for a skill installed from a source, nemia skills update ${name}.`,
      AlreadyExists,
    );
  return there;
}

/**
 * The skill `name` of the folder of skills `from` copied whole into the folder of skills `to`, under the same name: what the board's skill
 * picker does with a builtin skill, so an agent of yours can give it — an agent of the store finds skills in the store and the
 * repository it runs on, never in the checkout Nemia's builtin skills come from. A write of its own, done before and apart from any
 * save of an agent.
 *
 * Judged whole before a byte is written, each refusal by name: `to` is a `skills/` beside the workflows the board lists — the store's, or a
 * repository's — unless `{ anywhere: true }`; the name is a skill's (`skillNameRefusal`); `from` has that skill, a folder holding a
 * SKILL.md whose card entry reads (`skillEntryOf`), so a copy is never a skill no agent could be given; nothing in it is a link, since a
 * copy would follow it and bring in whatever it points at; and `to` has no skill of that name, which a copy would write over. It is then
 * copied into a hidden folder beside where it goes and renamed into place, so a copy that fails part-way leaves no half a skill to be
 * found.
 *
 * With `over`, the version (`skillVersion`) the folder already in place must hold, the copy replaces an installed skill: the folder is
 * replaced whole, and refused as `Conflict` where it holds another version, so a change made since is never written over unseen.
 * Without `over`, a skill in place is never written over. With `dryRun` every judgement is made and nothing is copied: the answer holds the
 * files it would copy.
 * @param home The store's root, whose workflows' folders are the places a copy may go.
 * @param from The folder of skills copied from.
 * @param to The folder of skills copied into.
 * @param name The skill's name.
 */
export function copySkill(
  home: string,
  from: string,
  to: string,
  name: string,
  { anywhere = false, known = NO_KNOWN, over, dryRun = false }: { anywhere?: boolean; known?: Known; over?: string; dryRun?: boolean } = {},
) {
  const refuse = refuseSkill;
  const at = path.resolve(to);
  const linkWhy = 'a copy follows a link, and would bring in whatever it points at, outside the skill.';
  judgeSkillPlace(home, at, name, anywhere, known, 'Copy it', linkWhy);
  const source = path.join(path.resolve(from), name);
  if (fs.lstatSync(source, { throwIfNoEntry: false })?.isSymbolicLink()) refuse(name, linkRefusal(source, linkWhy));
  const skillFile = path.join(source, 'SKILL.md');
  if (!fs.lstatSync(skillFile, { throwIfNoEntry: false })?.isFile()) {
    refuse(
      name,
      `${path.resolve(from)} has no skill named ${name}: a skill is a folder holding a SKILL.md, and ${skillFile} is not there.`,
      NotFound,
    );
  }
  const files = (fs.readdirSync(source, { recursive: true }) as string[]).sort();
  const linked = files.find((file) => fs.lstatSync(path.join(source, file)).isSymbolicLink());
  if (linked !== undefined) refuse(name, linkRefusal(path.join(source, linked), linkWhy));
  try {
    skillEntryOf(skillFile, name, fs.readFileSync(skillFile, 'utf8'));
  } catch (err) {
    if (err instanceof WorkflowError) throw err;
    refuse(name, err instanceof Error ? err.message : String(err));
  }
  const there = copyOverRefused(name, at, over);
  const target = path.join(at, name);
  if (dryRun) return { dir: target, name, written: files.filter((file) => fs.statSync(path.join(source, file)).isFile()) };
  fs.mkdirSync(at, { recursive: true });
  const staging = path.join(at, `.${name}.copying-${process.pid}-${Date.now()}`);
  try {
    fs.cpSync(source, staging, { recursive: true, errorOnExist: true, force: false });
    if (there) {
      const aside = path.join(at, `.${name}.replaced-${process.pid}-${Date.now()}`);
      fs.renameSync(target, aside);
      try {
        fs.renameSync(staging, target);
      } catch (err) {
        fs.renameSync(aside, target);
        throw err;
      }
      fs.rmSync(aside, { recursive: true, force: true });
    } else fs.renameSync(staging, target);
  } catch (err) {
    fs.rmSync(staging, { recursive: true, force: true });
    throw err;
  }
  const written = files.filter((file) => fs.statSync(path.join(target, file)).isFile());
  return { dir: target, name, written };
}

/**
 * A copy or a write of a skill refused, in the package's words: `words` thrown as `NotFound` for a skill not there, as `AlreadyExists`
 * for a name already taken, as `Conflict` for a skill that changed since it was read, and as a `WorkflowError`, an `Invalid`, for
 * anything else judged. Nothing is thrown for no words.
 */
const refuseSkill = (name: string, words: string | undefined, kind?: typeof NotFound | typeof AlreadyExists | typeof Conflict) => {
  if (!words) return;
  if (kind) throw new kind({ message: words, details: { kind: 'Skill', name } });
  throw new WorkflowError([{ reason: 'FieldValueInvalid', message: words }]);
};

/**
 * The refusals a copy and a write of a skill share, judged before either reads a byte of it: `at` is a `skills/` beside the workflows the
 * board lists — the store's, or that of a repository a factory names — unless `anywhere`; `name` is a skill's (`skillNameRefusal`); and
 * neither `at` nor the folder it is in is a link, which a write would follow out of the store.
 */
function judgeSkillPlace(home: string, at: string, name: string, anywhere: boolean, known: Known, verb: string, linkWhy: string) {
  if (path.basename(at) !== SKILLS_FOLDER)
    refuseSkill(
      name,
      `${at} is not a folder of skills: the skills agents give are in the ${SKILLS_FOLDER}/ beside ${AGENTS_FOLDER}/. Name <workflows>/${SKILLS_FOLDER}.`,
    );
  if (!anywhere && !isWorkflowsHolderAt(home, path.dirname(at), known)) {
    refuseSkill(
      name,
      `${at} is not the store's ${SKILLS_FOLDER}/ (${path.join(path.resolve(home, 'workflows'), SKILLS_FOLDER)}) nor a repository's the store knows (<repo>/workflows/${SKILLS_FOLDER}, for a factory's repo). ${verb} to one of the two, give its repository to a factory (nemia apply -f volume.yaml -n <factory> (spec.path the repository, spec.readOnly false)), or pass { anywhere: true } to write ${at} all the same.`,
    );
  }
  refuseSkill(name, skillNameRefusal(name));
  for (const place of [at, path.dirname(at)])
    if (fs.lstatSync(place, { throwIfNoEntry: false })?.isSymbolicLink()) refuseSkill(name, linkRefusal(place, linkWhy));
}

/**
 * A change `writeSkill` makes: a whole skill, as the board's form writes it — with its other text files (`files`), the whole set of them,
 * where they are given — or its `preload:` line alone, as the board's switch does.
 */
export type SkillChange = (SkillDraft & { readonly files?: readonly SkillOther[] }) | { name: string; preload: boolean };

/**
 * What `writeSkill` did: the skill's folder, its SKILL.md as written, its version now (`skillVersion`), and the files it wrote there; under
 * `dryRun`, what it would, at the version sent.
 */
export type SkillWritten = { dir: string; name: string; text: string; version: string; written: string[] };

/** The version of the skill just written into `dir` (`skillVersion`); refused as `NotFound`, `notThere` said, where its SKILL.md
 * is gone. */
function versionWritten(dir: string, notThere: string) {
  const version = skillVersion(dir);
  if (version === null)
    throw new NotFound({
      message: `${notThere}: it was removed as it was written. Write it again.`,
      details: { kind: 'Skill', name: path.basename(dir) },
    });
  return version;
}

/**
 * What is at the skill folder `dir` now, as the version judgement reads it (`definitionVersionRefusal`): nothing; something that is no
 * skill — a file, or a folder whose SKILL.md is not a file of its own; or a skill at its version (`skillVersion`).
 * @param dir The skill's folder.
 */
export function skillThere(dir: string) {
  if (!fs.lstatSync(dir, { throwIfNoEntry: false })) return { kind: 'none' } satisfies DefinitionThere;
  const version = fs.lstatSync(path.join(dir, 'SKILL.md'), { throwIfNoEntry: false })?.isFile() ? skillVersion(dir) : null;
  return (version === null ? { kind: 'other' } : { kind: 'held', version }) satisfies DefinitionThere;
}

/** A version judged refused (`definitionVersionRefusal`), thrown as the refusal of its kind; nothing for none. */
const refuseVersion = (name: string, refused: VersionRefused | null) => {
  if (refused !== null)
    refuseSkill(
      name,
      refused.message,
      refused.kind === 'NotFound'
        ? NotFound
        : refused.kind === 'AlreadyExists'
          ? AlreadyExists
          : refused.kind === 'Conflict'
            ? Conflict
            : undefined,
    );
};

/**
 * Every judgement of a write of a skill, made before a byte is written: the place, the files, the version and the SKILL.md as it would be.
 * @param home The store's root.
 * @param to The folder of skills written in.
 * @param change The skill as written.
 * @param options What `writeSkill` is given besides the change.
 */
function skillWriteJudged(
  home: string,
  to: string,
  change: SkillChange,
  { version, anywhere = false, known = NO_KNOWN, base }: SkillWriteOptions,
) {
  const at = path.resolve(to);
  const name = change?.name;
  judgeSkillPlace(
    home,
    at,
    name,
    anywhere,
    known,
    'Write it',
    'a write follows a link, and would write whatever it points at, outside the store.',
  );
  const target = path.join(at, name);
  const file = path.join(target, 'SKILL.md');
  const named = `${SKILLS_FOLDER}/${name}`;
  const whole = 'body' in change;
  const files = whole ? change.files : undefined;
  refuseSkill(name, skillFilesRefusal(files));
  for (const place of [target, file]) {
    if (fs.lstatSync(place, { throwIfNoEntry: false })?.isSymbolicLink())
      refuseSkill(name, linkRefusal(place, "a skill's files are its own, and a write would follow the link. Remove it by hand."));
  }
  const rendered = (was?: string) => {
    try {
      return whole ? renderSkill(change, was) : withPreload(file, was ?? '', change.preload);
    } catch (err) {
      throw new WorkflowError([{ reason: 'FieldValueInvalid', message: err instanceof Error ? err.message : String(err) }]);
    }
  };
  if (version === null) {
    if (!whole)
      refuseSkill(
        name,
        `${named} is a change of \`preload:\` alone, and there is no skill to change: write the whole skill — its description and instructions — to make it.`,
      );
    refuseVersion(name, definitionVersionRefusal('skill', name, 'write', skillThere(target), undefined));
    return { at, target, file, name, named, files, text: rendered(), made: true };
  }
  const held = base === undefined ? target : path.join(path.resolve(base), name);
  refuseVersion(name, definitionVersionRefusal('skill', name, 'write', skillThere(held), version));
  refuseSkill(name, filesPlaceRefusal(held, files));
  return { at, target, file, name, named, files, text: rendered(fs.readFileSync(path.join(held, 'SKILL.md'), 'utf8')), made: false };
}

/** What a write of a skill is given besides the change: the version it was read at, where it is allowed, and `dryRun` and `base`. */
type SkillWriteOptions = { version: string | null; anywhere?: boolean; known?: Known; dryRun?: boolean; base?: string };

/**
 * A skill of the folder of skills `to` written: made, with `{ version: null }`, or changed, with the version it was read at. What the
 * board's skill page does — a person writes a skill of their own in the store's library, where an agent of the store finds it. A skill's
 * version is digested into the version of every agent that gives it (`agentVersion`), so a change of it is a change of every one of them.
 *
 * Judged whole before a byte is written, each refusal by name: the place and the name as a copy judges them (`judgeSkillPlace`); a SKILL.md
 * that is not a file of the folder's own — a link — which the write would follow; for a skill made, a name already taken (a `Conflict`),
 * and a change of its `preload:` alone, which has no skill to change; for one changed, a skill not there (`NotFound`) and one whose files
 * moved since the version was read (a `Conflict`); and a skill the card reader would refuse (`renderSkill`, `withPreload`), in its words,
 * an `Invalid` as the rest are. A skill whose SKILL.md does not read may be written — that is how it is mended — so only what is written
 * must read. A whole change that gives its other text files (`files`) gives the whole set of them (`filesWritten`): each path one inside
 * the folder (`skillFilesRefusal`), no link on the way to it (`filesPlaceRefusal`), and a file that is not text never touched. A skill
 * made is written in a hidden folder beside where it goes and renamed into place, and a change through a hidden file beside each file
 * it writes, so a write that fails leaves no half a file. With `dryRun` every judgement is made and nothing is written: the answer is what
 * it would write, at the version sent. With `base`, the folder of skills a change reads the skill from where `to` holds none yet (a
 * builtin's copy not made), the place stays judged at `to`.
 * @param home The store's root, whose workflows' folders are the places a write may go.
 * @param to The folder of skills written in.
 * @param change The skill as written: its draft, and its other text files where given.
 * @param options The version it was read at (null for a new skill), where it is allowed, `dryRun` and `base`.
 */
export function writeSkill(home: string, to: string, change: SkillChange, options: SkillWriteOptions) {
  const judged = skillWriteJudged(home, to, change, options);
  const { at, target, file, name, named, files, text, made } = judged;
  if (options.dryRun === true)
    return { dir: target, name, text, version: options.version ?? '', written: ['SKILL.md', ...filesGiven(files)] };
  let others: string[];
  if (made) {
    fs.mkdirSync(at, { recursive: true });
    const staging = path.join(at, `.${name}.writing-${process.pid}-${Date.now()}`);
    try {
      fs.mkdirSync(staging);
      fs.writeFileSync(path.join(staging, 'SKILL.md'), text);
      others = filesWritten(staging, files);
      fs.renameSync(staging, target);
    } catch (err) {
      fs.rmSync(staging, { recursive: true, force: true });
      throw err;
    }
  } else {
    writeWhole(file, text);
    others = filesWritten(target, files);
  }
  return { dir: target, name, text, version: versionWritten(target, `${named} is not in ${at}`), written: ['SKILL.md', ...others] };
}
