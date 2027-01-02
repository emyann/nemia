/**
 * Nemia's folder in the store, `$WF_ROOT/nemia/`: her memory
 * (`memory/`, the one part of it her session writes, read here and made here before she is filed), the instruction her session is filed
 * with (`prompt.md`, composed by the keeper), the custom words she was last filed or told with (`told.json`, the keeper's record), her
 * tasks and the marks of her current one (`session.json`, the keeper's record, with the fingerprint of the definition her current task was
 * filed with), why the keeper could not trust her folder (`untrusted.json`, the keeper's record, there only while its write is refused),
 * the allow rules the person gave her at a prompt (`allows.json`, the keeper's record), and what is built in
 * with her in the package's
 * `nemia/` folder, a plugin: her definition (`agents/nemia.md`), her skills and the MCP port's server entry.
 *
 * Beneath the verbs, beside `subscription.store.ts`: it imports no store of runs.
 */
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { Option, Result, Schema } from 'effect';
import { CONFIG_FOLDERS, fileableRule } from 'agent-runtime/vocabulary';
import { fileReads } from '../file-reads/file-reads.store.ts';
import { parseAgent } from '../agents/agents.ts';
import { stepFrom } from '../workflow/index.ts';
import { POLICY_FOLDER } from '../auto/index.ts';
import { Invalid, NotFound } from '../refusal/refusal.ts';
import { nemiaPrompt, type NemiaSession } from './nemia.ts';
import { writeWhole } from '../whole-file/whole-file.store.ts';
import type { ChatAt } from '../chat/chat.model.ts';

/**
 * Her folder in the store: her session's working folder.
 * @param home The store's root folder.
 */
export const nemiaDir = (home: string) => path.join(home, 'nemia');

/**
 * Her memory: the facts she alone writes, one file each.
 * @param home The store's root folder.
 */
export const memoryDir = (home: string) => path.join(nemiaDir(home), 'memory');

/**
 * The instruction her session is filed with: what is built in, then the person's custom words.
 * @param home The store's root folder.
 */
export const promptFile = (home: string) => path.join(nemiaDir(home), 'prompt.md');

/**
 * The keeper's record of the person's custom words her session was last filed or told with (`ToldCustom`).
 * @param home The store's root folder.
 */
export const toldFile = (home: string) => path.join(nemiaDir(home), 'told.json');

/**
 * The keeper's record of her session (`NemiaSession`): her tasks and the marks of her current one.
 * @param home The store's root folder.
 */
export const sessionFile = (home: string) => path.join(nemiaDir(home), 'session.json');

/**
 * The keeper's record of why it could not give her harness's trust to her folder: there only while that write is refused.
 * @param home The store's root folder.
 */
export const untrustedFile = (home: string) => path.join(nemiaDir(home), 'untrusted.json');

/**
 * The keeper's record of why its last beat failed, there only while its beats fail (`writeUnkept`).
 * @param home The store's root folder.
 */
export const unkeptFile = (home: string) => path.join(nemiaDir(home), 'unkept.json');

/**
 * The keeper's record of the allow rules the person gave her at a prompt (`writeAllows`), which her next session is filed with.
 * @param home The store's root folder.
 */
export const allowsFile = (home: string) => path.join(nemiaDir(home), 'allows.json');

/**
 * What is built in with her, a plugin folder her inside session loads: her definition, `agents/nemia.md`, and her skills, `skills/`,
 * which the store's MCP port serves too, to a session outside the store (`NEMIA_SKILLS`).
 */
export const SHIPPED_NEMIA = path.join(import.meta.dirname, '..', '..', 'nemia');

/**
 * Her skills folder: a folder of skill folders, each with its `SKILL.md`, as her inside session loads them and as the store's MCP port
 * serves them to a session outside it (`operate`, her role said to that seat, among them).
 */
export const NEMIA_SKILLS = path.join(SHIPPED_NEMIA, 'skills');

/**
 * The skills her plugin folder holds, each as her session names it (`<plugin>:<folder>`), sorted: the closed list her task carries, so
 * her session is listed these and none of a mounted folder's. The plugin is named by its folder, which `test/nemia-keeper.test.ts` holds
 * to the name in its manifest.
 * @param dir The plugin folder, the one built into the store (`SHIPPED_NEMIA`) when absent.
 */
export function herSkills(dir: string = SHIPPED_NEMIA) {
  const root = path.join(dir, 'skills');
  return fs
    .readdirSync(root)
    .sort()
    .filter((folder) => fs.statSync(path.join(root, folder, 'SKILL.md'), { throwIfNoEntry: false })?.isFile())
    .map((folder) => `${path.basename(dir)}:${folder}`);
}

/** The file that defines her, frontmatter and instruction: the plugin's agent, read by the keeper and rendered as her `operate` skill. */
export const nemiaDefinition = () => path.join(SHIPPED_NEMIA, 'agents', 'nemia.md');

/** Every file under `dir`, as paths from it in sorted order. */
// oxlint-disable-next-line landmines-types/no-explicit-return-types -- recursive: its type cannot be inferred through its own call
const filesUnder = (dir: string, from = ''): string[] =>
  fs
    .readdirSync(path.join(dir, from), { withFileTypes: true })
    .flatMap((entry) => {
      const at = path.join(from, entry.name);
      return entry.isDirectory() ? filesUnder(dir, at) : [at];
    })
    .sort();

/**
 * The fingerprint of the definition the store has built in: the first sixteen hex characters of a sha256 over each file of her plugin
 * folder, its path from the folder and its bytes, in the order of the paths. A Deployment's pod-template-hash is the prior art: the keeper
 * compares it with the one her current task was filed with (`NemiaSession.definition`).
 * @param dir The plugin folder, the one built into the store (`SHIPPED_NEMIA`) when absent.
 */
export function builtinDefinition(dir: string = SHIPPED_NEMIA) {
  const hash = createHash('sha256');
  for (const file of filesUnder(dir)) {
    hash.update(`${file}\0`);
    hash.update(fs.readFileSync(path.join(dir, file)));
    hash.update('\0');
  }
  return hash.digest('hex').slice(0, 16);
}

/**
 * Her definition as a step is read, frontmatter judged as an agent's: her fence, mode and model, and her instruction (`body`). Refused
 * (`Invalid`): a mode but `auto`, in which she reads unasked while her derived fence asks; and an `askTools:` line or a rule on `nemia` in
 * her `allowedTools:`, which her fence derives from the command table (`nemiaFence`): a hand list there would drift from it.
 * @param file The path of her definition, the plugin's agent file (nemiaDefinition) when absent.
 */
export function readNemia(file: string = nemiaDefinition()) {
  const text = fs.readFileSync(file, 'utf8');
  if (/^askTools:/m.test(text))
    throw new Invalid({
      message: `${file}: her askTools: is derived from the command table: take it out of nemia.md.`,
      details: { kind: 'Agent', name: 'nemia', causes: [{ reason: 'FieldValueNotSupported', field: 'ask' }] },
    });
  const agent = parseAgent('nemia', text);
  const step = stepFrom('nemia/agents/nemia.md', agent.keys, agent.body, undefined);
  const handed = (step.allowedTools ?? []).filter((rule) => /^Bash\(\s*nemia\b/.test(rule));
  if (handed.length)
    throw new Invalid({
      message: `${file}: her allowedTools: ${handed.join(', ')} is derived from the command table: take it out of nemia.md.`,
      details: { kind: 'Agent', name: 'nemia', causes: [{ reason: 'FieldValueNotSupported', field: 'allow' }] },
    });
  if (step.permissionMode !== 'auto')
    throw new Invalid({
      message: `${file}: her permissionMode is ${step.permissionMode ?? 'not set'}, and she reads unasked while her fence asks what waits on the person: permissionMode: auto.`,
      details: { kind: 'Agent', name: 'nemia', causes: [{ reason: 'FieldValueInvalid' }] },
    });
  return step;
}

/** The package she is built into: its `package.json` names its `nemia`. */
const PACKAGE = path.join(import.meta.dirname, '..', '..');

/** A path's real path, or undefined where it is not there. */
const realOf = (at: string) => {
  try {
    return fileReads.realpathSync(at);
  } catch {
    return undefined;
  }
};

/** A `package.json`'s `bin`, as `declaredNemia` reads it: one path, or the paths by name. */
const binIn = Schema.decodeUnknownOption(
  Schema.fromJsonString(
    Schema.Struct({ bin: Schema.optional(Schema.Union([Schema.String, Schema.Struct({ nemia: Schema.optional(Schema.String) })])) }),
  ),
);

/** Whether `file`, a real path, is the `nemia` bin its own package's `package.json` declares, the package found from it up. */
const declaredNemia = (file: string) => {
  for (let dir = path.dirname(file); path.dirname(dir) !== dir; dir = path.dirname(dir)) {
    let text: string;
    try {
      text = fileReads.readFileSync(path.join(dir, 'package.json'), 'utf8');
    } catch {
      continue;
    }
    const bin = Option.getOrUndefined(binIn(text))?.bin;
    const named = typeof bin === 'object' ? bin.nemia : undefined;
    return named !== undefined && realOf(path.join(dir, named)) === file;
  }
  return false;
};

/**
 * The folder whose `nemia` is the bin of the same checkout or release as the package `root`: from the package's real path up, at each
 * folder its `node_modules/.bin` (a checkout, a local install), then its `bin` (a global prefix), the first whose `nemia` resolves to a
 * bin its package declares and lies under that same folder — the client in `apps/cli` of this checkout, the one npm linked beside this
 * package. Undefined where none does: a `nemia` that is another tree's is passed over.
 * @param root The package's folder to search up from, this package's when absent.
 */
export function ownBin(root: string = PACKAGE) {
  let at = realOf(root);
  while (at !== undefined) {
    const under = at;
    const found = [path.join(at, 'node_modules', '.bin'), path.join(at, 'bin')].find((bin) => {
      const real = realOf(path.join(bin, 'nemia'));
      return real !== undefined && real.startsWith(`${under}${path.sep}`) && declaredNemia(real);
    });
    if (found !== undefined) return found;
    at = path.dirname(at) === at ? undefined : path.dirname(at);
  }
  return undefined;
}

/**
 * The deny rules on every write in the store `root` but her own folder's: an `Edit` rule on each entry at its top, a folder's whole, the
 * rules for auto among them whether or not their folder is there yet (`POLICY_FOLDER`), and on her instruction, the record
 * of the custom words she was told (`toldFile`), why her folder could not be trusted (`untrustedFile`), why the keeper's last beat
 * failed (`unkeptFile`), the keeper's record of her session (`sessionFile`) and the rules the person allowed her (`allowsFile`), the six
 * files of her folder she does not own, and on each folder a harness reads as its own configuration (`CONFIG_FOLDERS`).
 * What holds a program she starts is the wall, which gives her folder read-only but for her memory (`nemiaSpec`); these hold her own
 * edits on a machine with none too. Read at each filing, so a folder the store gains is denied at the next.
 * @param home The store's root folder, whose entries are denied.
 */
export function storeDenies(home: string) {
  let names: string[];
  try {
    names = fs.readdirSync(home).sort();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code !== 'ENOENT') throw err;
    names = [];
  }
  const own = path.basename(nemiaDir(home));
  return [
    ...names
      .filter((name) => name !== own && name !== POLICY_FOLDER)
      .map((name) => path.join(home, name))
      .map((at) => (fs.statSync(at, { throwIfNoEntry: false })?.isDirectory() ? `Edit(/${at}/**)` : `Edit(/${at})`)),
    `Edit(/${path.join(home, POLICY_FOLDER)}/**)`,
    `Edit(/${promptFile(home)})`,
    `Edit(/${toldFile(home)})`,
    `Edit(/${untrustedFile(home)})`,
    `Edit(/${unkeptFile(home)})`,
    `Edit(/${sessionFile(home)})`,
    `Edit(/${allowsFile(home)})`,
    ...CONFIG_FOLDERS.map((folder) => `Edit(/${path.join(nemiaDir(home), folder)}/**)`),
  ];
}

/** The keeper's record of her session as decoded: her tasks, the definition the current one was filed with, its marks. */
const SessionSchema = Schema.Struct({
  tasks: Schema.Array(Schema.String.check(Schema.isNonEmpty())),
  definition: Schema.optionalKey(Schema.String),
  idleSince: Schema.optionalKey(Schema.String),
  rested: Schema.optionalKey(Schema.String),
  stoppedSeen: Schema.optionalKey(Schema.String),
});

/**
 * The keeper's record of her session (`sessionFile`), or undefined where it kept none, or one that does not read as one: its next write
 * replaces it, so a file a hand broke stops no filing.
 * @param home The store's root folder.
 */
export function readSession(home: string) {
  let text: string;
  try {
    text = fs.readFileSync(sessionFile(home), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const read = Schema.decodeUnknownResult(Schema.fromJsonString(SessionSchema))(text);
  return Result.isSuccess(read) ? { ...read.success, tasks: [...read.success.tasks] } : undefined;
}

/**
 * Writes the keeper's record of her session whole, through a hidden file renamed over it, so no reader reads half of it.
 * @param home The store's root folder.
 * @param session Her tasks and the marks of her current one.
 */
export function writeSession(home: string, session: NemiaSession) {
  fs.mkdirSync(nemiaDir(home), { recursive: true });
  writeWhole(sessionFile(home), `${JSON.stringify(session)}\n`);
}

/**
 * Her tasks, oldest first, the last her current one: the keeper's record's; none where it kept none.
 * @param home The store's root folder.
 */
export function herTasks(home: string) {
  return readSession(home)?.tasks ?? [];
}

/**
 * Her chat in the store: its rows are kept under her name.
 * @param home The store's root folder.
 */
export const nemiaChat = (home: string) => ({ home, chat: 'nemia' }) satisfies ChatAt;

/**
 * Her chat as the chat's verbs and its delivery are given it: where it is kept (`nemiaChat`), her tasks, oldest first (`herTasks`), and
 * whether a message starts her where no task of hers is open (`wakes`) and, where it does not, why (`whyNot`): the keeper's record of
 * why it could not trust her folder, else of why its last beat failed.
 * @param home The store's root folder.
 */
export const nemiaChatPlace = (home: string) => {
  const whyNot = readUntrusted(home) ?? readUnkept(home)?.message ?? null;
  return { ...nemiaChat(home), tasks: herTasks(home), wakes: whyNot === null, whyNot };
};

/**
 * Writes `text` as the instruction her session is filed with (`promptFile`), and answers the file.
 * @param home The store's root folder.
 * @param text The instruction to write.
 */
export function writePrompt(home: string, text: string) {
  fs.mkdirSync(nemiaDir(home), { recursive: true });
  fs.writeFileSync(promptFile(home), text);
  return promptFile(home);
}

/**
 * Records `custom` as the words her session was last filed or told with (`toldFile`): none where undefined.
 * @param home The store's root folder.
 * @param custom The person's custom words for her, or undefined where there are none.
 */
export function writeTold(home: string, custom: string | undefined) {
  fs.mkdirSync(nemiaDir(home), { recursive: true });
  fs.writeFileSync(toldFile(home), `${JSON.stringify(custom === undefined ? {} : { words: custom })}\n`);
}

/** The decoded record of the words she was last filed or told with: an object, with words, if any, as a string. */
const ToldSchema = Schema.Struct({ words: Schema.optionalKey(Schema.String) });

/**
 * The custom words her session was last filed or told with (`toldFile`), or undefined where the keeper kept no record, or one that does
 * not read as one: a session filed before the keeper kept them, read off her instruction instead (`customChanged`).
 * @param home The store's root folder.
 */
export function readTold(home: string) {
  let text: string;
  try {
    text = fs.readFileSync(toldFile(home), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const read = Schema.decodeUnknownResult(Schema.fromJsonString(ToldSchema))(text);
  return Result.isSuccess(read) ? { ...read.success } : undefined;
}

/**
 * Records why the keeper could not give her harness's trust to her folder (`untrustedFile`), or, where `refused` is undefined, removes
 * the record: the trust is given.
 * @param home The store's root folder.
 * @param refused The words saying why the trust was refused and what to do, or undefined where it is given.
 */
export function writeUntrusted(home: string, refused: string | undefined) {
  if (refused === undefined) return fs.rmSync(untrustedFile(home), { force: true });
  fs.mkdirSync(nemiaDir(home), { recursive: true });
  fs.writeFileSync(
    untrustedFile(home),
    `${JSON.stringify({ refused })}
`,
  );
}

/** The decoded record of why her folder could not be trusted. */
const UntrustedSchema = Schema.Struct({ refused: Schema.String });

/**
 * Why the keeper could not give her harness's trust to her folder (`untrustedFile`), or undefined where it kept no such record, or one
 * that does not read as one.
 * @param home The store's root folder.
 */
export function readUntrusted(home: string) {
  let text: string;
  try {
    text = fs.readFileSync(untrustedFile(home), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const read = Schema.decodeUnknownResult(Schema.fromJsonString(UntrustedSchema))(text);
  return Result.isSuccess(read) ? read.success.refused : undefined;
}

/** The keeper's record of a failed beat: the refusal's words and when its beats began to fail. */
export type Unkept = { message: string; since: string };

const UnkeptSchema = Schema.Struct({ message: Schema.String, since: Schema.String });

/**
 * Records why the keeper's last beat failed (`unkeptFile`), written whole, or, where `unkept` is undefined, removes the record: the
 * beat kept her.
 * @param home The store's root folder.
 * @param unkept The refusal's words and when the beats began to fail, or undefined where the beat kept her.
 */
export function writeUnkept(home: string, unkept: Unkept | undefined) {
  if (unkept === undefined) return fs.rmSync(unkeptFile(home), { force: true });
  fs.mkdirSync(nemiaDir(home), { recursive: true });
  writeWhole(unkeptFile(home), `${JSON.stringify(unkept)}\n`);
}

/**
 * The keeper's record of why its last beat failed (`unkeptFile`), or undefined where it kept none, or one that does not read as one.
 * @param home The store's root folder.
 */
export function readUnkept(home: string) {
  let text: string;
  try {
    text = fs.readFileSync(unkeptFile(home), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
  const read = Schema.decodeUnknownResult(Schema.fromJsonString(UnkeptSchema))(text);
  return Result.isSuccess(read) ? { ...read.success } : undefined;
}

/**
 * Writes the instruction her session is filed with (`promptFile`): her builtin instruction, then the person's custom words for her,
 * `custom`, where there are any (read through the Agent door, `keep.verb.ts`), and records those words (`writeTold`). Answers the file.
 * @param home The store's root folder.
 * @param body Her builtin instruction, her definition's body.
 * @param custom The person's custom words for her, or undefined where there are none.
 */
export function composePrompt(home: string, body: string, custom: string | undefined) {
  const file = writePrompt(home, nemiaPrompt(body, custom));
  writeTold(home, custom);
  return file;
}

/**
 * The instruction her task was last filed or told with (`promptFile`), or undefined where none was ever written.
 * @param home The store's root folder.
 */
export function filedPrompt(home: string) {
  try {
    return fs.readFileSync(promptFile(home), 'utf8');
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return undefined;
    throw err;
  }
}

/** A fact's name: a file of her memory, a letter or a digit first, and no folder. */
const FACT = /^[A-Za-z0-9][A-Za-z0-9._-]*$/;

/**
 * Her facts, by file name, in name order; none where she has written none.
 * @param home The store's root folder.
 */
export function listFacts(home: string) {
  try {
    return fs
      .readdirSync(memoryDir(home), { withFileTypes: true })
      .filter((entry) => entry.isFile() && FACT.test(entry.name))
      .map((entry) => entry.name)
      .sort();
  } catch (err) {
    if ((err as NodeJS.ErrnoException).code === 'ENOENT') return [];
    throw err;
  }
}

/**
 * One fact's words. Refused (`NotFound`) where she keeps no fact by that name, naming the ones she keeps.
 * @param home The store's root folder.
 * @param name The fact's name, a file of her memory.
 */
export function readFact(home: string, name: string) {
  if (!listFacts(home).includes(name)) {
    const kept = listFacts(home);
    throw new NotFound({
      message: `Nemia keeps no fact named ${name}: ${kept.length ? `she keeps ${kept.join(', ')}` : 'she keeps none yet'} (nemia memory lists them).`,
      details: { kind: 'Agent', name: 'nemia', causes: [{ reason: 'FieldValueNotFound', field: `memory[${name}]` }] },
    });
  }
  return fs.readFileSync(path.join(memoryDir(home), name), 'utf8');
}

/** The decoded record of the rules the person allowed her. */
const AllowsSchema = Schema.Struct({ allow: Schema.Array(Schema.String) });

/** Every rule the file of the kept rules holds (`allowsFile`), or `undefined` where it is not there or does not read as its record. */
const allowsRead = (home: string) => {
  try {
    const read = Schema.decodeUnknownResult(Schema.fromJsonString(AllowsSchema))(fs.readFileSync(allowsFile(home), 'utf8'));
    return Result.isSuccess(read) ? read.success.allow : undefined;
  } catch {
    return undefined;
  }
};

/**
 * The allow rules the person gave her at a prompt, as the keeper kept them (`allowsFile`), each one a session can be filed with
 * (`fileableRule`): none where it kept none, or where the file does not read as its record, so a file a hand broke stops no filing and
 * she asks again.
 * @param home The store's root folder.
 */
export const readAllows = (home: string) => (allowsRead(home) ?? []).filter(fileableRule);

/**
 * Writes the allow rules the person gave her at a prompt (`allowsFile`) whole, a rule a line, so a person takes one back by its line. A
 * file there that does not read is never written over, since it may hold rules a hand broke by one comma: it is moved aside first, under a
 * name nothing has (`allows.unread-<n>.json`). Answers the path it was moved to, `undefined` where none was.
 * @param home The store's root folder.
 * @param allow Every rule kept, as a settings file spells one.
 */
export function writeAllows(home: string, allow: readonly string[]) {
  const dir = nemiaDir(home);
  fs.mkdirSync(dir, { recursive: true });
  const broken = fs.existsSync(allowsFile(home)) && allowsRead(home) === undefined;
  let n = 1;
  while (fs.existsSync(path.join(dir, `allows.unread-${n}.json`))) n++;
  const aside = broken ? path.join(dir, `allows.unread-${n}.json`) : undefined;
  if (aside !== undefined) fs.renameSync(allowsFile(home), aside);
  writeWhole(allowsFile(home), `${JSON.stringify({ allow }, null, 2)}\n`);
  return aside;
}

/**
 * Her memory's folder, made where it is not there: the wall gives her a folder to write only where one is. Refused (`Invalid`) where
 * something else stands there, a link included, which would give her session whatever it points at. Answers the folder.
 * @param home The store's root folder.
 */
export function madeMemory(home: string) {
  const dir = memoryDir(home);
  fs.mkdirSync(nemiaDir(home), { recursive: true });
  const there = fs.lstatSync(dir, { throwIfNoEntry: false });
  if (there === undefined) fs.mkdirSync(dir);
  else if (!there.isDirectory())
    throw new Invalid({
      message: `${dir} is not a folder, so Nemia's session cannot be given it to write her memory in: move it aside, and the keeper makes the folder at its next beat.`,
      details: { kind: 'Agent', name: 'nemia', causes: [{ reason: 'FieldValueInvalid', field: 'nemia/memory' }] },
    });
  return dir;
}
