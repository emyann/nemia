import type { LineOf, WithLine } from '../../contracts/skill-line.contract.ts';
import type { OfferOf } from '../../contracts/skill-offer.contract.ts';
import type { SkillAddOfferOf, SkillRemoveOf } from '../../contracts/skill-add.contract.ts';
import type { CatalogSkillOfferOf, LibrarySkillRemoveOf } from '../../contracts/library-skill.contract.ts';
import type { SkillGiveOf } from '../../contracts/skill-give.contract.ts';
import type { GivenSkill, SkillCost, SkillSource } from './api/library.ts';
import type { SkillDetail, SkillPlace, SkillUser } from './api/skills.ts';

/** What each place of skills is called on the board. */
export const PLACE_LABELS: Readonly<Record<SkillSource, string>> = {
  factory: 'Factory',
  user: 'Library',
  repo: 'Repository',
  builtin: 'Built in',
};

/** A given skill's badge: where an agent of yours finds it. */
export const SOURCE_BADGES: Readonly<Record<SkillSource, string>> = {
  factory: "the factory's",
  user: 'the user library',
  repo: 'this repository',
  builtin: 'built into Nemia',
};

/**
 * What a turn carries of a skill, in words: named, its listing — its name and description, which the session reads to decide to load it —
 * and its body only in a turn that loads it; preloaded, the whole of it every turn, cached as Claude Code's own prompt is.
 * @param cost What the skill costs a turn, in tokens, and whether it is preloaded.
 */
export function costWords(cost: SkillCost) {
  if (cost.preload) return `loaded every turn — about ${cost.perTurn.toLocaleString('en')} tokens (cached)`;
  return `about ${cost.listed.toLocaleString('en')} tokens a turn, ${cost.body.toLocaleString('en')} more when loaded`;
}

/**
 * The skills the form gives, one row each in its order: where an agent of yours finds each now (`places`, the picker's list, read again
 * after a copy), else as the agent was read (`given`): a skill named with its folder, which the list never has, is its read row whole,
 * with where it was found. A name found in neither is said to be missing once the list is read; before, it is only named.
 * @param names The skills' names the form gives, in its order.
 * @param given The skills as the agent was read.
 * @param places The picker's list of where an agent of yours finds skills, or undefined while it is not read.
 */
export function givenRows(names: readonly string[], given: readonly GivenSkill[], places: readonly SkillPlace[] | undefined) {
  const found = (places ?? []).flatMap((place) => place.skills);
  return names.map((name) => {
    const row = found.find((skill) => skill.name === name);
    if (row) return { name, from: row.from, foundIn: null, entry: row.entry, error: row.error, preload: row.preload, cost: row.cost };
    const read = given.find((skill) => skill.name === name);
    if (read) return read;
    const error = places ? `\`${name}\` not found. Add it or remove it.` : null;
    return { name, from: null, foundIn: null, entry: null, error, preload: false, cost: null };
  });
}

/**
 * What the picker offers for the skill `row`: to add it by name, with Copy beside it for a builtin skill that no place shadows; that the
 * form gives it already; that an agent of yours finds its name elsewhere first; or why it cannot be given (`SkillOffer`).
 * @param row The skill as the picker's list has it.
 * @param given The names of the skills the form gives already.
 */
export const offerOf: OfferOf = (row, given) => {
  if (row.error !== null || row.entry === null) return { kind: 'refused', why: row.error || 'Its SKILL.md does not read.' };
  if (row.from === 'builtin' && row.found) return { kind: 'found', where: row.found };
  return { kind: given.includes(row.name) ? 'given' : 'add', copy: row.from === 'builtin' };
};

/**
 * What the Add box does with a skill of the library: offers it, or says why not — the factory's list holds its name already, its SKILL.md
 * does not read, or it is one of Nemia's own whose name your library has too (`SkillAddOffer`).
 * @param skill The library's skill: its name, whose it is, why it does not read and where else its name is found.
 * @param listed The names of the rows the factory's list holds.
 */
export const skillAddOfferOf: SkillAddOfferOf = (skill, listed) => {
  if (listed.includes(skill.name)) return { kind: 'listed' };
  if (skill.error !== null) return { kind: 'refused' };
  if (skill.origin === 'builtin' && skill.found !== null) return { kind: 'shadowed' };
  return { kind: 'add' };
};

/**
 * What the Library's Add does with one item of a catalog: a plugin is installed on its catalog's page; a package goes to a factory; a
 * skill your library has from there is installed; one whose name your library holds from elsewhere is held; any other is offered.
 * @param item The catalog's item: its name, its kind, and whether your library has it from there.
 * @param library The names of the skills your library holds.
 */
export const catalogSkillOfferOf: CatalogSkillOfferOf = (item, library) => {
  if (item.kind === 'plugin') return { kind: 'plugin' };
  if (item.kind !== 'skill') return { kind: 'package' };
  if (item.installed) return { kind: 'installed' };
  if (library.includes(item.name)) return { kind: 'held' };
  return { kind: 'add' };
};

/**
 * The names the Add box holds as in the factory's list already: every row's but a missing one's that adding mends, as it
 * does not one a built-in workflow alone holds.
 * @param rows The rows of the factory's list, each with its name, whether it is missing and whether a built-in workflow alone holds it.
 */
export const listedNamesOf = (rows: ReadonlyArray<{ readonly name: string; readonly missing: boolean; readonly workflowOnly: boolean }>) =>
  rows.filter((row) => !row.missing || row.workflowOnly).map((row) => row.name);

/**
 * Whether a skill's page offers to remove it from the library, or why it is kept: Nemia's own is never removed, and yours stays while a
 * factory uses it.
 * @param skill The skill: whose it is, and the factories that use it.
 */
export const librarySkillRemoveOf: LibrarySkillRemoveOf = (skill) => {
  if (skill.origin === 'builtin') return { kind: 'kept', why: 'builtin' };
  return skill.factories.length === 0 ? { kind: 'remove' } : { kind: 'kept', why: 'used' };
};

/**
 * What the Give sheet offers for one agent or step: a factory's own is given the skill or has it taken back, your library's is changed on
 * its page, and a repository's or Nemia's own has nothing to press.
 * @param holder The agent or step: where it is read from, and whether its own `skills:` line names the skill.
 */
export const skillGiveOf: SkillGiveOf = (holder) => {
  if (holder.origin === 'user') return 'page';
  if (holder.origin !== 'factory') return 'none';
  return holder.named ? 'take-back' : 'give';
};

/** A step's file opened by its frontmatter: its opening line, what it says, and the rest from its closing line on. */
const FRONTMATTER = /^(---[ \t]*\r?\n)([\s\S]*?)(^---[ \t]*(?:\r?\n|$)[\s\S]*)$/m;

/** A `skills:` line of a frontmatter: its key, its value, its comment and its line end. */
const SKILLS_LINE = /^(skills:)(?:[ \t]*([^#\s].*?))?([ \t]+#.*|[ \t]*)(\r?\n)/m;

/** A `skills:` value written whole in brackets or in one pair of quotes: what opens it, what it lists, and what closes it. */
const WRAPPED = /^(?:(\[)(.*)(\])|(["'])((?:(?!\4).)*)(\4))$/;

/** A `skills:` value apart: what opens and closes it, and the names it lists, each without its quotes. */
const valueOf = (value: string) => {
  const [, bracket, inBrackets, bracketEnd, quote, inQuotes, quoteEnd] = WRAPPED.exec(value) ?? [];
  const names = (inBrackets ?? inQuotes ?? value)
    .split(',')
    .map((name) => name.trim().replace(/^(['"])(.*)\1$/, '$2'))
    .filter(Boolean);
  return { open: bracket ?? quote ?? '', names, close: bracketEnd ?? quoteEnd ?? '' };
};

/** A step's file apart at its `skills:` line, which is null where it has none. Throws as `withSkillsLine` says. */
function skillsLineIn(text: string) {
  const parts = text.startsWith('---') ? FRONTMATTER.exec(text) : null;
  if (parts === null) throw new Error('The file has no frontmatter: edit the file.');
  const [, open = '', front = '', rest = ''] = parts;
  const line = SKILLS_LINE.exec(front);
  if (line === null) return { open, front, rest, line };
  const [whole, key = '', value = '', comment = '', end = ''] = line;
  const after = front.slice(line.index + whole.length);
  if (/^(?:[ \t]+\S|-[ \t])/.test(after) || (value.startsWith('[') && !value.endsWith(']')))
    throw new Error('Its skills: value runs over several lines: edit the file.');
  return { open, front, rest, line: { before: front.slice(0, line.index), key, value: valueOf(value), comment, end, after } };
}

/** A skill's name without the volume a `skills:` line may say it is of (`<skill>@<volume>`). */
const bareOf = (name: string) => name.split('@')[0] ?? name;

/**
 * Whether `names` hold the skill, in either spelling: bare, or with the volume it is of (`<skill>@<volume>`).
 * @param names The names a `skills:` line lists.
 * @param skill The skill's name, in either spelling.
 */
export const namesSkill = (names: readonly string[], skill: string) => names.some((name) => bareOf(name) === bareOf(skill));

/**
 * The names a `skills:` line lists once the skill is given or taken back: `names` as they are where they say so already; else with the
 * skill last, or without it in either spelling.
 * @param names The names the line lists.
 * @param skill The skill's name, as the line is to spell it.
 * @param given Whether the line is to name it.
 */
export const skillsWith = (names: readonly string[], skill: string, given: boolean) => {
  if (namesSkill(names, skill) === given) return names;
  return given ? [...names, skill] : names.filter((name) => bareOf(name) !== bareOf(skill));
};

/**
 * The names a step's file lists on its `skills:` line, none where it has no such line; null where the line cannot be read here.
 * @param text The step's file.
 */
export const skillsOnFile = (text: string) => {
  try {
    return skillsLineIn(text).line?.value.names ?? [];
  } catch {
    return null;
  }
};

/**
 * A step's file with `skill` named by its `skills:` line, or no longer: the line changed, written last in the frontmatter where there is
 * none, or taken out with its last name, and every other byte as it was. The text unchanged where the line says so already. Throws where
 * the file has no frontmatter, or the value runs over several lines, saying to edit the file.
 * @param text The step's file as read.
 * @param skill The skill's name, as the line is to spell it.
 * @param given Whether the line is to name it.
 */
export function withSkillsLine(text: string, skill: string, given: boolean) {
  const { open, front, rest, line } = skillsLineIn(text);
  if (line === null) return given ? `${open}${front}skills: ${skill}${open.endsWith('\r\n') ? '\r\n' : '\n'}${rest}` : text;
  const { before, key, value, comment, end, after } = line;
  const next = skillsWith(value.names, skill, given);
  if (next === value.names) return text;
  if (next.length === 0) return `${open}${before}${after}${rest}`;
  return `${open}${before}${key} ${value.open}${next.join(', ')}${value.close}${comment}${end}${after}${rest}`;
}

/**
 * Whether a row of the factory's list has Remove, or why it is kept: a skill of the factory's folders is never removed, a named one
 * stays in the list, and a skill the list holds no row of was not added.
 * @param row The row: where its skill is stored, whether the list holds a row of it, and whether an agent or a step names it.
 */
export const skillRemoveOf: SkillRemoveOf = (row) => {
  if (row.storedIn !== null && row.storedIn !== 'library' && row.storedIn !== 'builtin') return { kind: 'kept', why: 'folder' };
  if (row.named) return { kind: 'kept', why: 'named' };
  if (!row.chosen) return { kind: 'kept', why: 'not-added' };
  return { kind: 'remove' };
};

/**
 * A description as one line: its line breaks and runs of white space one space, its closing periods dropped; null where nothing is left.
 * What `lineOf` is handed, so that what it proves holds of a description as a SKILL.md writes it.
 * @param description The description as its SKILL.md says it, or null where none reads.
 */
export const oneLineOf = (description: string | null) =>
  (description ?? '')
    .replace(/\s+/g, ' ')
    .replace(/[\s.]+$/, '')
    .trim() || null;

/**
 * What `description` says after `opener`, where it opens with it and says something after; null elsewhere.
 * @param description The description, as `oneLineOf` gives it.
 * @param opener The words it may open with.
 */
const after = (description: string, opener: string) =>
  description.startsWith(opener) && description.length > opener.length ? description.slice(opener.length) : null;

/**
 * What a description says after an opener that already says when, or null where it opens with none.
 * @param description The description, as `oneLineOf` gives it.
 */
const afterWhen = (description: string) => {
  const use = after(description, 'Use when ');
  if (use !== null) return use;
  const it = after(description, 'Use it when ');
  if (it !== null) return it;
  const skill = after(description, 'Use this skill when ');
  if (skill !== null) return skill;
  return after(description, 'When ');
};

/**
 * What the picker offers to write for the skill just added: nothing where the instructions name it already (its name in backticks), else a
 * line, "Load the `name` skill when …", prefilled from its description: what the description says after an opening "Use when" or "When",
 * else "the work calls for it" and the description whole.
 * @param skill The skill added: its name and its description, null where none reads.
 * @param body The instructions of the layer it is added to.
 */
export const lineOf: LineOf = (skill, body) => {
  if (body.includes('`' + skill.name + '`')) return { kind: 'named' };
  const when =
    skill.description === null ? 'the work calls for it' : (afterWhen(skill.description) ?? 'the work calls for it: ' + skill.description);
  return { kind: 'offer', line: 'Load the `' + skill.name + '` skill when ' + when + '.' };
};

/**
 * The instructions with the line written at their end, as a paragraph of its own.
 * @param body The instructions of the layer, with no white space at their end (`trimEnd`).
 * @param line The line to write, one line with no white space around it.
 */
export const withLine: WithLine = (body, line) => (body.length === 0 ? line + '\n' : body + '\n\n' + line + '\n');

/**
 * A skill's form as a person types it: its name (its folder), a title, what it does, and its instructions, each a line or a text as
 * written; its tags and examples one a line. What the page sends is `draftOfForm`'s reading of it.
 */
export type SkillForm = { name: string; title: string; description: string; tags: string; examples: string; body: string };

/** The form of a new skill: nothing written yet. */
export const EMPTY_SKILL_FORM: SkillForm = { name: '', title: '', description: '', tags: '', examples: '', body: '' };

/**
 * A skill's form filled from its page: its draft as the file writes it — no title, tags or examples where the file has none, not the card's
 * fallbacks. A skill whose SKILL.md does not read has no draft: its form holds its name and its instructions, so it can be mended.
 * @param detail The skill's page as read: the skill, its draft where its file reads, and its instructions.
 */
export function skillFormOf(detail: Pick<SkillDetail, 'skill' | 'draft' | 'body'>) {
  const { draft } = detail;
  if (!draft) return { ...EMPTY_SKILL_FORM, name: detail.skill.name, body: detail.body };
  return {
    name: draft.name,
    title: draft.title ?? '',
    description: draft.description ?? '',
    tags: (draft.tags ?? []).join('\n'),
    examples: (draft.examples ?? []).join('\n'),
    body: draft.body,
  };
}

const lines = (text: string) => {
  const each = text
    .split('\n')
    .map((line) => line.trim())
    .filter(Boolean);
  return each.length ? each : null;
};

/**
 * What the form sends: its name and description as typed, trimmed; a blank title as none; its tags and examples one a non-blank line, or
 * none; its instructions as written. `preload` is left out, so a save keeps the line the file has — the page's switch writes it, on its
 * own.
 * @param form The form as typed.
 */
export function draftOfForm(form: SkillForm) {
  return {
    name: form.name.trim(),
    title: form.title.trim() || null,
    description: form.description.trim(),
    tags: lines(form.tags),
    examples: lines(form.examples),
    body: form.body,
  };
}

/**
 * Whether the form says something other than what it was filled with: what would be written differs, not only its blank lines.
 * @param form The form as typed now.
 * @param was The form as it was filled.
 */
export function skillEdited(form: SkillForm, was: SkillForm) {
  return JSON.stringify(draftOfForm(form)) !== JSON.stringify(draftOfForm(was));
}

/**
 * What the page says of the switch beside what a turn carries now (`costWords`): what the other position would carry — on, the body too,
 * about four characters a token, loaded every turn and cached as Claude Code's own prompt is; off, only its name and what it does.
 * @param cost What the skill costs a turn, in tokens, and whether it is preloaded now.
 */
export function preloadWords(cost: SkillCost) {
  if (cost.preload) return 'Off: loaded only when needed.';
  return `On: about ${cost.body.toLocaleString('en')} more tokens a turn, cached.`;
}

/**
 * Who a change of the skill — its switch included — reaches: every agent that gives it, by name, from the next run started; or none yet.
 * @param users The agents that give the skill.
 */
export function reachWords(users: readonly SkillUser[]) {
  if (!users.length) return 'No agent gives it.';
  const names = users.map((user) => (user.from === 'repo' ? `${user.name} (this repository)` : user.name));
  return `Changes reach ${names.join(', ')} from their next run.`;
}

/**
 * The skill the page's form is drawn from, given the one it was drawn from and the one read now. A form with nothing unsaved follows the
 * read; one holding unsaved words keeps what it was drawn from, so a read that finds the file changed — a focus refetch, or the read after
 * a stale refusal — does not remount it and throw the words away. The page then says the file moved (`drawn.version !== now.version`).
 * Another skill read on the same page (its params changed) is never held.
 * @param drawn The skill the form was drawn from.
 * @param now The skill as read now.
 * @param changed Whether the form holds unsaved words.
 */
export function drawnSkill(drawn: SkillDetail, now: SkillDetail, changed: boolean) {
  return (drawn.version === now.version || !changed || drawn.skill.dir !== now.skill.dir ? now : drawn) satisfies SkillDetail;
}
