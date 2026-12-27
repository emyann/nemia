/**
 * The I/O of an agent copied into a person's library that the library's two writers do not do: the agent file read (`readSource`), the
 * skills it gives found (`skillsOf`), each part judged against the library (`partsOf`), a file written beside an agent of the library
 * (`writeBeside`: its schema where the library holds the agent, its views), what a failed copy wrote removed (`removeWritten`), and
 * the record of the copy (`copyRecordFile`), whose one writer this is (`writeCopyRecord`). Nothing is written into the folder copied from.
 */
import fs from 'node:fs';
import path from 'node:path';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { frontmatterKey } from '../former/former.ts';
import { linkRefusal } from '../folder/folder.ts';
import { givenSkillOf } from '../keys/index.ts';
import { yourSkillsDir, yoursOf } from '../yours/yours.ts';
import { agentDraftOf, agentNameReason, agentNameRefusal, renderAgent, type AgentDraft, type DefinitionThere } from '../agents/agents.ts';
import { copyRecordFile, readCopyRecord, sourceSkills, sourceVersion, type CopyRecord } from '../agents/read.store.ts';
import { isBuiltinSkill } from '../skills/read.store.ts';

/**
 * One part of a copy: what it is called in a refusal and `--keep`, whether the library holds a file at its place, whether it holds it as
 * it is or holds none, whether `--keep` keeps the library's, and how it differs.
 */
export type Part = { part: string; held: boolean; same: boolean; kept: boolean; differs: string };

/** A file beside an agent, which a key of the agent names: its name and its text. */
export type BesideFile = { file: string; text: string };

/**
 * The agent file `file`, read as the library would hold it under `as`: its draft, the text it renders to, and the files its `output:`,
 * its `view:` and its `gateView:` name, the two views each with what a person calls it.
 */
export type Source = {
  file: string;
  draft: AgentDraft;
  text: string;
  schema: BesideFile | null;
  views: readonly (BesideFile & { what: string })[];
};

/** The keys of an agent that name a view of its closeout, each with what a person calls it. */
const VIEWS = [
  ['view', 'closeout view'],
  ['gateView', 'gate view'],
] as const;

/** A skill an agent gives: its name, and the folder it is found in. */
export type SourceSkill = { name: string; dir: string };

/**
 * A skill an agent gives, with what the Skill door holds of it: what is at its name in the library (`library`) and the version of the
 * one it is copied from (`source`), null where none is held there.
 */
export type SkillJudged = SourceSkill & { library: DefinitionThere; source: string | null };

/** The fix of an agent file the copy does not read: the line deleted from a copy of the file, and that copy copied. */
const deleteFix = (file: string) =>
  `To copy it all the same, copy ${file} somewhere of yours, delete that line there, and copy from that path: nemia copy agents/<name> --file <that path>.`;

/**
 * The agent file `file`, read: refused as `NotFound` where it is not there, and as `Invalid` where it is no agent the store would run.
 * @param file The agent's file.
 * @param as The name the copy takes (`--as`), or undefined to keep the agent's own.
 */
export function readSource(file: string, as: string | undefined) {
  const at = path.resolve(file);
  const agent = as ?? path.basename(at, '.md');
  if (!fs.lstatSync(at, { throwIfNoEntry: false })?.isFile())
    throw new NotFound({
      message: `${at} is not there, or is not a file: name an agent's file. nemia agents sources lists the agents the store knows, by file.`,
      details: { kind: 'Agent', name: agent, causes: [{ reason: 'FieldValueNotFound', field: 'file' }] },
    });
  if (!at.endsWith('.md'))
    throw new Invalid({
      message: `${at} is not an agent's file: an agent is a <name>.md. Name one.`,
      details: { kind: 'Agent', name: agent, causes: [{ reason: 'FieldValueInvalid', field: 'file' }] },
    });
  const read = (f: string) => {
    try {
      return fs.readFileSync(path.resolve(path.dirname(at), f), 'utf8');
    } catch {
      return undefined;
    }
  };
  let draft: AgentDraft;
  try {
    draft = agentDraftOf(path.basename(at, '.md'), fs.readFileSync(at, 'utf8'), read);
  } catch (err) {
    throw new Invalid({
      message: `${err instanceof Error ? err.message : String(err)} ${deleteFix(at)}`,
      details: { kind: 'Agent', name: agent, causes: [{ reason: 'FieldValueInvalid', field: 'file' }] },
    });
  }
  const named = agentNameRefusal(as);
  if (as !== undefined && named)
    throw new Invalid({
      message: `--as ${as}: ${named}`,
      details: { kind: 'Agent', name: agent, causes: [{ reason: agentNameReason(as), field: 'name' }] },
    });
  const renamed = { ...draft, name: as ?? draft.name };
  const text = renderAgent(renamed);
  const beside = (key: 'output' | 'view' | 'gateView') => {
    const named = frontmatterKey(text, key);
    const held = named === undefined ? undefined : read(named);
    return named === undefined || held === undefined ? null : { file: named, text: held };
  };
  return {
    file: at,
    draft: renamed,
    text,
    schema: beside('output'),
    views: VIEWS.flatMap(([key, what]) => {
      const held = beside(key);
      return held === null ? [] : [{ ...held, what }];
    }),
  };
}

/**
 * The skills the agent of `source` gives, by name and the folder each is found in. Nemia's own builtin ones, found by
 * name in every factory, are left out, and so is one named with its folder (`givenSkillOf`), a repository's own, which the agent names
 * and the library never holds.
 * @param source The agent read (`readSource`).
 * @param home The store's root.
 */
export function skillsOf(source: Source, home: string) {
  const names = (source.draft.skills ?? '')
    .split(',')
    .map((s) => s.trim())
    .filter(Boolean);
  const found = sourceSkills(source.file, home);
  return names.flatMap((name) => {
    if (givenSkillOf(name)?.folder !== undefined || givenSkillOf(name)?.volume !== undefined) return [];
    const dir = found.at.get(name);
    if (dir === undefined)
      throw new NotFound({
        message: `${source.file} gives the skill ${name}, found in none of ${found.looked.join(', ')}: put it beside the agent, in <folder>/skills/${name}, and copy again.`,
        details: { kind: 'Agent', name: source.draft.name, causes: [{ reason: 'FieldValueNotFound', field: `skills[${name}]` }] },
      });
    if (typeof dir !== 'string')
      throw new Invalid({
        message: `${dir.message} ${deleteFix(source.file)}`,
        details: { kind: 'Agent', name: source.draft.name, causes: [{ reason: 'FieldValueInvalid', field: `skills[${name}]` }] },
      });
    return isBuiltinSkill(dir) ? [] : [{ name, dir }];
  });
}

/** Whether `file` holds `text` as it is; false for a file not there. */
const holds = (file: string, text: string) => {
  try {
    return fs.readFileSync(file, 'utf8') === text;
  } catch {
    return false;
  }
};

/**
 * The library's file `file`, an agent's own, `whose` it is: whether a file is there. Refused as `Invalid`, in `writeAgent`'s words,
 * where it is a link, dangling or not: a write follows a link, out of the library.
 */
function heldOwn(file: string, whose: string, agent: string, part: string) {
  const there = fs.lstatSync(file, { throwIfNoEntry: false });
  if (there?.isSymbolicLink())
    throw new Invalid({
      message: linkRefusal(
        file,
        `${whose} is its own: a write follows a link, and would write into whatever it points at, outside the folder.`,
      ),
      details: { kind: 'Agent', name: agent, causes: [{ reason: 'FieldValueInvalid', field: part }] },
    });
  return there !== undefined;
}

/**
 * Each part of the copy of `source` into the library of `home`, judged: the agent, its schema, its views and each skill, each the same as
 * the library's or not there, else differing, and the fix of each that differs. A skill is judged by the versions the Skill door gave
 * (`SkillJudged`), held where anything is at its name in the library, the same where that is at the source's version. A link where the
 * agent, its schema or a view would be is refused.
 * @param source The agent read (`readSource`).
 * @param skills Each skill the agent gives, as the Skill door judged it.
 * @param keep The parts whose library copy is kept (`--keep`), by name or by the schema's or a view's file.
 * @param home The store's root.
 */
export function partsOf(source: Source, skills: readonly SkillJudged[], keep: readonly string[], home: string) {
  const agents = yoursOf('agents', home);
  const { name } = source.draft;
  const agentFile = path.join(agents, `${name}.md`);
  const agentHeld = heldOwn(agentFile, "an agent's file", name, `agents/${name}.md`);
  const parts: Part[] = [
    {
      part: `agents/${name}.md`,
      held: agentHeld,
      same: !agentHeld || holds(agentFile, source.text),
      kept: false,
      differs: `${agentFile} is another agent of that name: copy this one under a name of its own, --as <name>.`,
    },
  ];
  for (const beside of [...(source.schema === null ? [] : [{ ...source.schema, what: 'result schema' }]), ...source.views]) {
    const { what } = beside;
    const there = path.join(agents, beside.file);
    const held = heldOwn(there, `an agent's ${what}`, name, beside.file);
    parts.push({
      part: beside.file,
      held,
      same: !held || holds(there, beside.text),
      kept: keep.includes(beside.file),
      differs: `${there} differs from the ${what} beside ${source.file}: keep the library's with --keep ${beside.file}.`,
    });
  }
  for (const skill of skills) {
    const there = path.join(yourSkillsDir(home), skill.name);
    const held = skill.library.kind !== 'none';
    const version = skill.library.kind === 'held' ? skill.library.version : null;
    parts.push({
      part: skill.name,
      held,
      same: !held || version === skill.source,
      kept: keep.includes(skill.name),
      differs: `the skill ${skill.name} in ${there} differs from the one in ${skill.dir}: keep the library's with --keep ${skill.name}.`,
    });
  }
  return parts;
}

/**
 * `beside`, an agent's result schema or one of its views, written into the library's agents of `home`; the file written.
 * @param home The store's root.
 * @param beside The file's name and its text.
 */
export function writeBeside(home: string, beside: BesideFile) {
  const file = path.join(yoursOf('agents', home), beside.file);
  fs.mkdirSync(path.dirname(file), { recursive: true });
  fs.writeFileSync(file, beside.text);
  return file;
}

/**
 * Each of `paths` a failed copy wrote, removed, a folder with all it holds.
 * @param paths The files and folders the copy wrote.
 */
export function removeWritten(paths: readonly string[]) {
  for (const at of paths) fs.rmSync(at, { recursive: true, force: true });
}

/**
 * The record of the copy of `name` from `file` written, unless the one there already names that file at its version now; its file.
 * @param home The store's root.
 * @param name The agent's name in the library.
 * @param file The agent's file copied from.
 */
export function writeCopyRecord(home: string, name: string, file: string) {
  const at = copyRecordFile(home, name);
  const version = sourceVersion(file, home) ?? '';
  const was = readCopyRecord(home, name);
  if (was?.source === file && was.version === version) return at;
  const record: CopyRecord = { source: file, version, at: new Date().toISOString() };
  fs.mkdirSync(path.dirname(at), { recursive: true });
  fs.writeFileSync(at, `${JSON.stringify(record, null, 2)}\n`);
  return at;
}
