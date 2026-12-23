/**
 * A skill on an agent: the entry an agent's card lists for it (`skillEntryOf`), a SKILL.md written back from a draft (`renderSkill`,
 * `skillDraftOf`), the paths of its other text files judged (`skillFilesRefusal`), its `preload:` line switched alone (`withPreload`), a
 * rule it declares (`SkillRule`), and the paths of the work it is for (`appliesOf`, `appliesMatch`): its `applies:` line, globs from the
 * folder a session works on, its workspace, which `nemia stats` reads to tell a try that touched them; the harness ignores it.
 */
import type { LookedUp, LookupRoot } from '../../contracts/lookup.contract.ts';
import type { GivenToRunOf, OfferedNamesOf, SkillGetsOf, SkillUseRefusal, SkillUseStateOf } from '../../contracts/skill-reach.contract.ts';
import { FRONTMATTER, refuse, SKILLS_FOLDER, splitFrontmatter } from '../step/step.ts';
import { frontmatterKey } from '../former/former.ts';
import { skillNameRefusal } from '../agents/agents.ts';
import {
  frontmatterOrNull,
  readFrontmatter,
  renderFrontmatter,
  withKey,
  type FrontmatterPair,
  type FrontmatterValue,
} from '../frontmatter/frontmatter.ts';

/**
 * A rule a skill declares in the `rules.json` beside its SKILL.md (`readSkillRules`): its `id`, what it `says`, and the calls that break
 * it, each written as a `disallowedTools:` rule (`Bash(cat:*)`) that a call the harness denied is matched against (`disallowedBy`).
 */
export type SkillRule = { id: string; says: string; breaks: string[] };

/**
 * One thing an agent says it can do, in the A2A protocol's words: its `AgentSkill`, as `specification/a2a.proto` defines it (protocol 1.0)
 * and as the specification's sample card spells it in JSON — camelCase.
 *
 * `id`, `name`, `description` and `tags` are REQUIRED there and are required here. `examples` are the sentences a person would actually
 * type — "use this when…" is one. `inputModes` and `outputModes` are media types, and say nothing an agent's card does not already say by
 * default, so they are written only where they differ. A skill is a description, not a permission: the proto's own comment says skills
 * "represent the abilities of an agent … a more focused set of behaviors that the agent is likely to succeed at". Nothing reads them to
 * decide what a session may touch.
 */
export type AgentSkill = {
  id: string;
  name: string;
  description: string;
  tags: string[];
  examples?: string[];
  inputModes?: string[];
  outputModes?: string[];
};

/**
 * The keys of a SKILL.md's frontmatter its card entry is read from (`skillEntryOf`). The others are Claude Code's, or the run's
 * (`preload`).
 */
const ENTRY_KEYS = ['name', 'title', 'description', 'tags', 'examples'] as const;
type EntryKey = (typeof ENTRY_KEYS)[number];

/**
 * The card entry of one composed skill: its `AgentSkill`, read off its SKILL.md's frontmatter (`text`). `id` is the skill's folder, `name`
 * its `title:` — a key Claude Code ignores, for the card alone — or else its frontmatter `name`, or else the id, as Claude Code names a
 * skill; `description` is the frontmatter's, which the A2A protocol and Claude Code's listing both need, so a skill with none is refused;
 * `tags` are the frontmatter's, or the id when it gives none (the protocol marks them REQUIRED, and a skill written for Claude Code alone
 * has none); `examples` only when given. Pure: `file` is what a refusal calls the SKILL.md.
 *
 * Read as YAML (`readFrontmatter`), each key the card reads as its value: `tags` and `examples` a list of lines of text, the others one
 * text. Refused, with the form to write: a block still in the former line form, at its line (`readFrontmatter`), a list where a text is
 * read, a text where a list is, a map, an empty list or one with an empty item, and a card key set twice. `test/skills-rendered.test.ts`
 * holds this reading to js-yaml's on every SKILL.md the repository has. Keys the card does not read are passed over, whatever their form.
 * @param file What a refusal calls the SKILL.md.
 * @param id The skill's folder's name.
 * @param text The SKILL.md's text.
 */
export function skillEntryOf(file: string, id: string, text: string) {
  const { words, list } = entryValuesOf(file, text);
  const description = words('description');
  if (description === undefined) {
    refuse({
      reason: 'FieldValueRequired',
      field: 'description',
      message: `${file} has no \`description:\`, and the A2A protocol marks a skill's description REQUIRED — Claude Code lists a skill by it too. Write one line saying what it does: \`description: <what it does, one line>\`.`,
    });
  }
  const examples = list('examples');
  return {
    id,
    name: words('title') ?? words('name') ?? id,
    description,
    tags: list('tags') ?? [id],
    ...(examples && { examples }),
  };
}

/**
 * The card keys of a SKILL.md's frontmatter, each read as `skillEntryOf` reads it — one text, or a list of them — and refused as it
 * refuses.
 */
function entryValuesOf(file: string, text: string) {
  const { block } = splitFrontmatter(file, text);
  if (block === null) {
    refuse({
      reason: 'FieldValueRequired',
      message: `${file} has no frontmatter, and a skill's card entry is read from it: Claude Code lists a skill by its description. Open the file with \`---\`, \`description: <what it does, one line>\` and \`---\`.`,
    });
  }
  const { entries } = readFrontmatter(file, block);
  const values: Partial<Record<EntryKey, FrontmatterValue>> = {};
  for (const { key, value } of entries) {
    if (!(ENTRY_KEYS as readonly string[]).includes(key)) continue;
    const reading = key as EntryKey;
    if (Object.hasOwn(values, reading))
      refuse({
        reason: 'FieldValueDuplicate',
        field: reading,
        message: `${file}: \`${reading}\` is set twice, and YAML reads no file that says two things. Keep one line.`,
      });
    values[reading] = value;
  }
  const words = (key: EntryKey) => {
    const value = values[key];
    if (value !== undefined && typeof value !== 'string')
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${file}: \`${key}\` is one line of text, not a list or a map. Write it so: \`${key}: <${key === 'description' ? 'what it does' : key}>\`.`,
      });
    return value?.trim() || undefined;
  };
  const list = (key: EntryKey) => {
    const value = values[key];
    if (value === undefined || value === '') return undefined;
    const example = key === 'tags' ? '[code, review]' : '["Use this when…"]';
    if (typeof value === 'string')
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${file}: \`${key}: ${value}\` is one line of text, and \`${key}\` is a list: \`${key}: ${example}\`.`,
      });
    if (!Array.isArray(value))
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${file}: \`${key}\` is a map, and it is a list: \`${key}: ${example}\`.`,
      });
    const items = value as readonly FrontmatterValue[];
    if (!items.length)
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${file}: \`${key}\` is an empty list, which says as little as none. Give ${key === 'tags' ? 'a word or two' : 'one'} — \`${key}: ${example}\` — or delete the line${key === 'tags' ? ', and the skill is tagged with its name' : ''}.`,
      });
    if (items.some((item) => typeof item !== 'string' || !item.trim()))
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${file}: \`${key}\` is not a list of words, each a line of text. Write it so: \`${key}: ${example}\`.`,
      });
    return (items as readonly string[]).map((item) => item.trim());
  };
  return { words, list };
}

/**
 * A skill as it is written: what `renderSkill` takes, and what `skillDraftOf` reads off a SKILL.md. `name` is its folder, and the
 * frontmatter's `name:`; `title` the human name its card entry is given (`title:`, which Claude Code ignores); `description` what it does,
 * one line, which Claude Code lists it by; `tags` and `examples` its card entry's, each a list of one-line items; `preload`, whether the
 * run appends it whole to Claude Code's own prompt, so it is carried on every turn; and `body`, its instructions. A key unset is left out,
 * or `null`.
 */
export type SkillDraft = {
  name: string;
  title?: string | null;
  description?: string | null;
  tags?: readonly string[] | null;
  examples?: readonly string[] | null;
  /** Left out, an edit keeps the line the file has. */
  preload?: boolean;
  body: string;
};

/** A text file of a skill's folder beside its SKILL.md: its path in the folder, with `/`, at any depth, and its text. */
export type SkillOther = { readonly path: string; readonly text: string };

/**
 * Why the files a write of a skill gives are not its other text files, or undefined where they are: each path in the folder, written with
 * `/` — never absolute, empty, with an empty, `.` or `..` part, or a `\\` — never its SKILL.md, which the spec's body writes, and each
 * given once. Pure.
 * @param files The other text files a write gives, or undefined where it gives none.
 */
export function skillFilesRefusal(files: readonly SkillOther[] | undefined) {
  if (files === undefined) return undefined;
  const fix = "give each file by its path in the skill's folder, with /, as notes/how.md.";
  for (const [i, { path }] of files.entries()) {
    if (path.startsWith('/') || /^[A-Za-z]:/.test(path)) return `a skill's file ${JSON.stringify(path)} is absolute: ${fix}`;
    if (path.includes('\\')) return `a skill's file ${JSON.stringify(path)} is written with \\: ${fix}`;
    if (path.split('/').some((part) => part === '' || part === '.' || part === '..'))
      return `a skill's file ${JSON.stringify(path)} is no path inside its folder — empty, or with an empty, . or .. part: ${fix}`;
    if (path === 'SKILL.md') return "a skill's files are those beside its SKILL.md, which its body writes: leave SKILL.md out of them.";
    if (files.findIndex((other) => other.path === path) !== i) return `a skill's file ${path} is given twice: give each file once.`;
  }
  return undefined;
}

/** The frontmatter keys `renderSkill` writes. Every other key a SKILL.md has is kept as written: Claude Code's, or another tool's. */
const SKILL_WRITES = ['name', 'title', 'description', 'tags', 'examples', 'preload'];

/**
 * The draft of the skill `id` from its SKILL.md's `text`: what the board's form is filled from. Its title, tags and examples as written —
 * none where the file writes none, not the card's fallbacks — and refused, in `skillEntryOf`'s words, where the card reader refuses the
 * file.
 * @param file What a refusal calls the SKILL.md.
 * @param id The skill's folder's name.
 * @param text The SKILL.md's text.
 */
export function skillDraftOf(file: string, id: string, text: string) {
  const { words, list } = entryValuesOf(file, text);
  const { description } = skillEntryOf(file, id, text);
  const { body } = splitFrontmatter(file, text);
  return {
    name: id,
    title: words('title') ?? null,
    description,
    tags: list('tags') ?? null,
    examples: list('examples') ?? null,
    preload: frontmatterKey(text, 'preload') === 'true',
    body,
  };
}

/**
 * A skill as its SKILL.md: `name:` its folder, `title:`, `description:`, `tags:` and `examples:`, each only where set, written through
 * `renderFrontmatter` (quoted where plain would read otherwise, the lists as YAML lists); then every other key `was` — the file as it is,
 * on an edit — has, as written, with its comments (`keptKeys`); `preload: true` where it is set, or, left out of the draft, where `was`
 * says so; and its instructions. What the card reader reads (`skillEntryOf`), which judges the result before it is returned: a draft the
 * reader would refuse — no description, an empty list — is refused here, in its words. Refused before that: a name that is not a skill's
 * (`skillNameRefusal`), and a line break in a value, since a card's value is one line. Pure.
 * @param draft The skill as the board's form gives it.
 * @param was The SKILL.md as it is, on an edit; undefined for a skill made.
 */
export function renderSkill(draft: SkillDraft, was?: string) {
  const named = skillNameRefusal(draft?.name);
  if (named !== undefined) refuse({ reason: 'FieldValueInvalid', message: named });
  const file = `${SKILLS_FOLDER}/${draft.name}/SKILL.md`;
  const oneLine = (key: string, text: string) => {
    if (/[\r\n]/.test(text))
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${file}: \`${key}\` holds a line break, and a card's value is one line. Write it on one line.`,
      });
    return text;
  };
  const words = (key: 'title' | 'description') => {
    const value = draft[key] == null ? '' : oneLine(key, String(draft[key]).trim());
    return (value ? [[key, value]] : []) satisfies FrontmatterPair[];
  };
  const list = (key: 'tags' | 'examples') => {
    const value = draft[key];
    if (value == null) return [] satisfies FrontmatterPair[];
    if (!Array.isArray(value))
      refuse({
        reason: 'FieldValueInvalid',
        field: key,
        message: `${file}: \`${key}\` is a list of one-line items, and the draft's is ${JSON.stringify(value)}.`,
      });
    return [[key, value.map((item) => oneLine(key, String(item).trim())).filter(Boolean)]] satisfies FrontmatterPair[];
  };
  const preload = draft.preload ?? (was !== undefined && frontmatterKey(was, 'preload') === 'true');
  const block =
    renderFrontmatter([['name', draft.name], ...words('title'), ...words('description'), ...list('tags'), ...list('examples')]) +
    (was === undefined ? '' : keptKeys(was)) +
    (preload ? renderFrontmatter([['preload', 'true']]) : '');
  const text = `---\n${block}---\n${String(draft.body ?? '').trim()}\n`;
  skillEntryOf(file, draft.name, text);
  return text;
}

/**
 * The keys of `text`'s frontmatter `renderSkill` does not write, as they are written, with their comments: the block with each key it
 * writes taken out (`withKey`), so a value, its form and a comment stay as they were. None for a file with no frontmatter, one that never
 * closes, or one whose frontmatter reads in neither form, which no reader can tell the keys of.
 */
function keptKeys(text: string) {
  try {
    const { block } = splitFrontmatter('', text);
    return block === null ? '' : SKILL_WRITES.reduce((kept, key) => withKey('SKILL.md', kept, key, undefined), block);
  } catch {
    return '';
  }
}

/**
 * `text`, a SKILL.md, with its `preload:` key alone changed: `preload: true` when `on`, and no key when not, each other key, its form and
 * its comments as written (`withKey`), and the body as it was. What the board's switch writes, so a skill whose other keys a render would
 * not keep is changed in that one key. Refused, naming the fix, for a file with no frontmatter; and judged by the reader after
 * (`frontmatterKey`), so a file it would read otherwise is refused rather than written.
 * @param file What a refusal calls the SKILL.md.
 * @param text The SKILL.md's text.
 * @param on Whether the skill is to be told whole.
 */
export function withPreload(file: string, text: string, on: boolean) {
  const { block } = splitFrontmatter(file, text);
  const normal = text.replace(/^\uFEFF/, '').replace(/\r\n/g, '\n');
  const opened = FRONTMATTER.exec(normal);
  if (block === null || opened === null)
    refuse({
      reason: 'FieldValueRequired',
      field: 'preload',
      message: `${file} has no frontmatter, and \`preload:\` is a line of it. Open the file with \`---\`, \`description: <what it does, one line>\` and \`---\`.`,
    });
  const rest = normal.slice(opened[0].length);
  const written = `---\n${withKey(file, block, 'preload', on ? 'true' : undefined)}---\n${rest}`;
  if ((frontmatterKey(written, 'preload') === 'true') !== on) {
    refuse({
      reason: 'FieldValueInvalid',
      field: 'preload',
      message: `${file}: its \`preload:\` could not be written so it reads ${on}: a line of its frontmatter sets it where a line of its own would not be read. Edit the file by hand.`,
    });
  }
  return written;
}

/**
 * `text`, a SKILL.md, without its `allowed-tools:` key, in any form it takes (a string, a block list or a flow list): each other key, its
 * form and its comments as written, and the body as it was. A text with no such key is returned as it is. A frontmatter Nemia's reader
 * refuses is cut as text, the key's line and those indented under it, so a block that reader does not take still grants nothing. What a
 * session's plugin is given of a skill, so a skill never grants a session a tool its step's fence does not: the step's own allow list is
 * where its allows are said.
 * @param file What a refusal calls the SKILL.md.
 * @param text The SKILL.md's text.
 */
export function withoutAllowedTools(file: string, text: string) {
  const { block } = splitFrontmatter(file, text);
  if (block === null) return text;
  const read = frontmatterOrNull(block);
  if (read !== null && !read.entries.some(({ key }) => key === 'allowed-tools')) return text;
  const normal = text.replace(/^\u{FEFF}/u, '').replace(/\r\n/g, '\n');
  const opened = FRONTMATTER.exec(normal);
  if (opened === null) return text;
  const rest = normal.slice(opened[0].length);
  if (read !== null) return `---\n${withKey(file, block, 'allowed-tools', undefined)}---\n${rest}`;
  const kept: string[] = [];
  let inKey = false;
  for (const line of block.replace(/\r\n/g, '\n').split('\n')) {
    inKey = /^allowed-tools\s*:/.test(line) || (inKey && /^(\s|-\s)/.test(line));
    if (!inKey) kept.push(line);
  }
  const cut = kept.join('\n').replace(/\n*$/, '\n');
  return cut === block.replace(/\r\n/g, '\n').replace(/\n*$/, '\n') ? text : `---\n${cut}---\n${rest}`;
}

/**
 * The globs a SKILL.md's `applies:` key names (`text`, the whole file): a YAML list of globs, or one glob, each from the folder a session
 * works on (`apps/web/**`). `[]` where it names none, or holds anything else — a map, an empty item — or the frontmatter does not read,
 * a block in the former line form among them.
 * @param text The SKILL.md's whole text.
 */
export function appliesOf(text: string) {
  let block: string | null;
  try {
    block = splitFrontmatter('', text).block;
  } catch {
    return [];
  }
  const read = block === null ? null : frontmatterOrNull(block);
  const entry = read?.entries.find(({ key }) => key === 'applies');
  if (read == null || entry === undefined) return [];
  const value = entry.value;
  const globs = Array.isArray(value) ? value : [value];
  return globs.every((g) => typeof g === 'string' && g.trim()) ? globs.map((g: string) => g.trim()) : [];
}

/** A glob as a pattern: `**` any folders, `*` any name's characters, `?` one of them, every other character itself. */
const globPattern = (glob: string) =>
  new RegExp(
    `^${glob
      .split(/(\*\*\/?|\*|\?)/)
      .map((part) =>
        part === '**/'
          ? '(?:.*/)?'
          : part === '**'
            ? '.*'
            : part === '*'
              ? '[^/]*'
              : part === '?'
                ? '[^/]'
                : part.replace(/[.+^${}()|[\]\\]/g, '\\$&'),
      )
      .join('')}$`,
  );

/**
 * Whether the file `file`, a path from the folder a session worked on, is one of the paths `globs` name (`appliesOf`).
 * @param file A path from the folder a session worked on.
 * @param globs The globs a SKILL.md's `applies:` names.
 */
export const appliesMatch = (file: string, globs: readonly string[]) => globs.some((g) => globPattern(g).test(file));

/** Whether a root may be read for the name: it holds it, and a library root only for a name `added`. */
const readable = (root: LookupRoot, added: boolean) => root.has && (!root.library || added);

/**
 * Which of the lookup roots a name is read from, or the refusal of a name one repository holds in both of its places, or two volumes
 * hold, as the doc of its contract's types says. A volume's own folder is read before the skills its dependencies ship, with no refusal.
 * @param roots The lookup roots, in their order: which repository each is a place of, whether it holds the name, whether it is the
 * store's library, and whether it is a volume's own folder or its dependencies'.
 * @param added Whether the factory the run is in has added the name from the library.
 */
export const lookedUp: LookedUp = (roots, added) => {
  const holding = roots.map((root, i) => (readable(root, added) ? i : -1)).filter((i) => i >= 0);
  const at = holding.at(0) ?? -1;
  const first = roots.at(at);
  if (at < 0 || first === undefined) return { kind: 'none' };
  if (first.repo === undefined) return { kind: 'found', at };
  const other = first.volume
    ? (roots
        .map((root, i) => (i > at && readable(root, added) && root.volume && root.repo !== first.repo ? i : -1))
        .filter((i) => i >= 0)
        .at(0) ?? -1)
    : -1;
  const again = first.dependency
    ? -1
    : (roots
        .map((root, i) => (i > at && readable(root, added) && root.dependency === false && root.repo === first.repo ? i : -1))
        .filter((i) => i >= 0)
        .at(0) ?? -1);
  return other < 0
    ? again >= 0
      ? { kind: 'both', at, again }
      : { kind: 'found', at }
    : again >= 0
      ? { kind: 'both', at, again }
      : { kind: 'volumes', at, again: other };
};

/**
 * Whether `name` is one the pattern `pattern` names: `*` stands for any run of characters of one name, every other character for itself.
 * @param pattern A name with `*` in it, or without.
 * @param name A folder's name.
 */
export const nameMatches = (pattern: string, name: string) =>
  new RegExp(`^${pattern.replace(/[.+^${}()|[\]\\?]/g, '\\$&').replace(/\*/g, '.*')}$`).test(name);

/**
 * Who gets a skill of a factory: the row of the factory's skill list where it has one, else the starting value of where the skill is
 * stored — the home's and a shared volume's (its switch on) every run, a repository's and its dependencies' (its switch on) the runs in
 * that repository, the factory's own files', the library's and Nemia's own only a step or an agent that names it. The home's own settings
 * turning it off win over both: the harness reads them in every session that starts in the home.
 * @param skill Where the skill is stored, its volume's switch, the list's row and the home's settings.
 */
export const skillGetsOf: SkillGetsOf = (skill) => {
  if (skill.homeOff) return 'named';
  if (skill.chosen !== null) return skill.chosen;
  switch (skill.storedIn) {
    case 'home':
      return 'every-run';
    case 'shared':
      return skill.switchedOn ? 'every-run' : 'named';
    case 'repository':
    case 'dependency':
      return skill.switchedOn ? 'one-repository' : 'named';
    case 'factory':
    case 'library':
    case 'builtin':
      return 'named';
  }
};

/**
 * Whether a skill reaches the sessions of one run: every run's, and the runs that work in the repository the skill is given to.
 * @param skill Who gets it, the repository it is given to and the repository the run works in.
 */
export const givenToRunOf: GivenToRunOf = (skill) => {
  switch (skill.gets) {
    case 'every-run':
      return true;
    case 'one-repository':
      return skill.repository !== null && skill.repository === skill.runRepository;
    case 'named':
      return false;
  }
};

/**
 * Whether a name is a row of the factory's skill list, and whether that row is missing.
 * @param skill Where the lookup finds it, whether the list has a row of it, whether an agent or a step gives it, whether
 * those that do are all of a built-in workflow that holds it, and whether no other place holds it.
 */
export const skillUseStateOf: SkillUseStateOf = (skill) => {
  if (skill.storedIn === null) return skill.remembered || skill.named ? 'missing' : 'absent';
  if (skill.storedIn !== 'library' && skill.storedIn !== 'builtin') return 'listed';
  if (skill.named && skill.byWorkflow) return 'listed';
  if (skill.remembered) return skill.workflowOnly ? 'missing' : 'listed';
  return skill.named ? 'missing' : 'absent';
};

/**
 * What a write of a row of the list is refused as, or null where it goes ahead.
 * @param write A put or a delete, where the lookup finds the skill, whether the list has a row of it and, for a put, who gets it and the
 * repository it names.
 */
export const skillUseRefusal: SkillUseRefusal = (write) => {
  if (write.does === 'delete')
    return write.remembered
      ? null
      : { kind: 'NotFound', message: 'The list holds no row of that skill: list the rows with nemia get skilluses -n <factory>.' };
  if (write.storedIn === null)
    return {
      kind: 'NotFound',
      message:
        'No skill of that name is found in the factory or the library: list them with nemia get skills -n <factory>, or install one with nemia skills add <source>.',
    };
  const stored = write.storedIn === 'repository' || write.storedIn === 'dependency';
  if (write.gets === 'one-repository' && write.repository === null && !stored)
    return {
      kind: 'Invalid',
      message:
        'Giving a skill to one repository names the repository: add --repository <volume> (nemia get volumes -n <factory> lists them).',
    };
  if (write.repository !== null && !(write.repositoryKnown && write.gets === 'one-repository'))
    return {
      kind: 'Invalid',
      message:
        'A repository is named only to give the skill to it, and must be one the factory works on: use --gets one-repository with a volume from nemia get volumes -n <factory>.',
    };
  return null;
};

/**
 * The names a session is offered: those the offered folders list, once each, without any the factory turned off.
 * @param names The names the offered folders list.
 * @param off The names the factory turned off.
 */
export const offeredNamesOf: OfferedNamesOf = (names, off) => [...new Set(names)].filter((name) => !off.includes(name));
