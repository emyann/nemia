/**
 * A factory's Workflow, Agent or Skill as its texts (`textsNow`): what a session finds lines in (`definitionsSearched`) and makes its
 * edits on (`objectsWhole`), each named by its step, by its file, or by neither for the definition's page; and those texts read back as
 * the spec the api serves (`specOfTexts`), by the readers that serve it, so an edited definition is proposed as any other. A text is named
 * as the object's spec names it, never by a path of the factory's tree.
 */
import fs from 'node:fs';
import path from 'node:path';
import { isDeepStrictEqual } from 'node:util';
import { Effect } from 'effect';
import type { EditableKind } from 'objects';
import { tried } from '../runtime-client.ts';
import { AgentName, SkillName } from '../agents/agents.model.ts';
import { CLAUDE_CODE_IGNORED, parseAgent, skillTurnCost } from '../agents/agents.ts';
import { BESIDE } from '../agents/beside/beside.ts';
import { isMarkdown, pageSettings, pageSettingsListed, workflowPageParts } from '../folder/folder.ts';
import { workflowDirAt } from '../folder/folder.store.ts';
import { needsDeclaredIn } from '../folder/needs.model.ts';
import { frontmatterKey } from '../former/former.ts';
import { frontmatterValues } from '../frontmatter/frontmatter.ts';
import { SkillDoor } from '../skills/skill-door.store.ts';
import { isReadme, isWorkflowPage, refuse, splitFrontmatter, WORKFLOW_PAGE } from '../step/step.ts';
import { agentSpecOf } from './agent-spec.ts';
import { folderTexts, skillsHolder, treeDir, type ProposalPlace } from './current.verb.ts';
import type { DefinitionText } from './edit.ts';
import { PICKED, skillSpecOf } from './skill-spec.ts';
import { fileParts, workflowSpecOf } from './workflow-spec.ts';

/** A definition's texts, and the read of a file beside them its page may name that is none of them yet: an agent's result schema. */
export type DefinitionTexts = { readonly texts: readonly DefinitionText[]; readonly beside: (file: string) => string | undefined };

/** No file beside. */
const NONE_BESIDE = () => undefined;

/** A text file of a workflow's folder as an edit names it; none for a README, which no spec carries. */
const workflowText = ({ name, text }: { readonly name: string; readonly text: string }) => {
  if (isWorkflowPage(name)) return [{ text }] satisfies DefinitionText[];
  if (name.endsWith('.md') && !isReadme(name)) return [{ step: name.slice(0, -'.md'.length), text }] satisfies DefinitionText[];
  return (isMarkdown(name) ? [] : [{ file: name, text }]) satisfies DefinitionText[];
};

/** An agent's file in the folder `dir` and the files its keys name beside it; none where the file is a link, which no agent is read by. */
const agentTexts = (dir: string, name: string) => {
  const beside = (file: string) => {
    try {
      return fs.readFileSync(path.resolve(dir, file), 'utf8');
    } catch {
      return undefined;
    }
  };
  const at = path.join(dir, `${name}.md`);
  if (fs.lstatSync(at, { throwIfNoEntry: false })?.isFile() !== true) return { texts: [], beside } satisfies DefinitionTexts;
  const text = fs.readFileSync(at, 'utf8');
  const named = new Set(BESIDE.flatMap(({ key }) => frontmatterKey(text, key) ?? []).filter((file) => !/[\\/]/.test(file)));
  const others = [...named].flatMap((file) => {
    const held = beside(file);
    return held === undefined ? [] : [{ file, text: held }];
  });
  return { texts: [{ text }, ...others], beside } satisfies DefinitionTexts;
};

/**
 * The texts of the definition `name` of `factory` as they are now, whether or not they parse: a Workflow's steps, its page and its other
 * text files, a README left out; an Agent's file and the files its keys name; a Skill's SKILL.md and its folder's other text files, from
 * the factory's home where the home holds it. Refused as `treeDir` refuses a factory with no tree.
 * @param place Where the factory's tree is.
 * @param factory The factory's name.
 * @param kind The kind of the definition.
 * @param name The definition's name, one that is there.
 */
export const textsNow = Effect.fn('textsNow')(function* (place: ProposalPlace, factory: string, kind: EditableKind, name: string) {
  switch (kind) {
    case 'Workflow': {
      const holder = yield* treeDir(place.home, factory, 'workflows');
      const texts = yield* tried(() => folderTexts(workflowDirAt(path.join(holder, name))).flatMap(workflowText));
      return { texts, beside: NONE_BESIDE } satisfies DefinitionTexts;
    }
    case 'Agent': {
      const dir = yield* treeDir(place.home, factory, 'agents');
      return (yield* tried(() => agentTexts(dir, AgentName.read(name)))) satisfies DefinitionTexts;
    }
    case 'Skill': {
      const at = yield* skillsHolder(place.home, factory, name);
      const door = (yield* SkillDoor).skills;
      const page = yield* door.read(SkillName.read(name), at);
      const others = yield* door.others(SkillName.read(name), at);
      const texts = [{ text: page.text }, ...others.map((other) => ({ file: other.path, text: other.text }))];
      return { texts, beside: NONE_BESIDE } satisfies DefinitionTexts;
    }
  }
});

/**
 * Refuses the text `label` where what it says would be dropped as the spec is read of it, rather than refused: a frontmatter YAML does
 * not read, and a page's `needs:` or `settings:` of a shape no page declares.
 */
const readsWhole = (label: string, text: string) => {
  const { block } = splitFrontmatter(label, text);
  try {
    if (block !== null) frontmatterValues(block);
  } catch (err) {
    refuse({
      reason: 'FieldValueInvalid',
      message: `${label}: its frontmatter does not read: ${err instanceof Error ? err.message : String(err)}`,
    });
  }
  if (label !== WORKFLOW_PAGE) return;
  const { why } = needsDeclaredIn(text);
  if (why !== undefined) refuse({ reason: 'FieldValueInvalid', field: 'needs', message: `${label}'s \`needs:\` do not read: ${why}` });
  pageSettings(text);
};

/**
 * The spec the texts of a definition say, by the readers that serve it; a Workflow's may be given some of its texts alone, whose part of
 * the spec is then answered. Throws the reader's refusal of a text that does not read.
 * @param kind The kind of the definition.
 * @param name The definition's name.
 * @param definition Its texts, and the read of a file beside them.
 */
export function specOfTexts(kind: EditableKind, name: string, definition: DefinitionTexts) {
  const { texts, beside } = definition;
  const page = texts.find((t) => t.step === undefined && t.file === undefined)?.text;
  switch (kind) {
    case 'Workflow': {
      for (const { step, file, text } of texts) if (file === undefined) readsWhole(step ?? WORKFLOW_PAGE, text);
      return workflowSpecOf(
        texts.map(({ step, file, text }) => ({ name: file ?? (step === undefined ? WORKFLOW_PAGE : `${step}.md`), text })),
      ) as object;
    }
    case 'Agent':
      return agentSpecOf(parseAgent(name, page ?? '', (file) => texts.find((t) => t.file === file)?.text ?? beside(file))) as object;
    case 'Skill': {
      readsWhole('SKILL.md', page ?? '');
      const others = texts.flatMap(({ file, text }) => (file === undefined ? [] : [{ path: file, text }]));
      return skillSpecOf(name, page ?? '', others, skillTurnCost(name, page ?? '').preload) as object;
    }
  }
}

/** What `text` says, its frontmatter's keys and its body, or undefined where its frontmatter does not read. */
const said = (text: string) => {
  try {
    return fileParts('the text', text);
  } catch {
    return undefined;
  }
};

/**
 * Whether two texts say the same, a comment or a layout of the frontmatter apart; never where either's frontmatter does not read.
 * @param was The one text.
 * @param is The other.
 */
export const saysSame = (was: string, is: string) => {
  const before = said(was);
  return before !== undefined && isDeepStrictEqual(before, said(is));
};

/**
 * Whether a write keeps the settings a workflow's page declares now over those `is` declares: the ones that read are the same on both, so
 * the write leaves the page's own, and one that does not read was added or taken out.
 * @param was The page's text as it is now.
 * @param is The page's text as it is to be.
 */
export const settingsUnkept = (was: string, is: string) => {
  const [before, after] = [workflowPageParts(was).settings, workflowPageParts(is).settings];
  return isDeepStrictEqual(pageSettingsListed(before), pageSettingsListed(after)) && !isDeepStrictEqual(namesIn(before), namesIn(after));
};

/** The names a page's `settings:` declares, whether or not each reads. */
const namesIn = (settings: unknown) => (typeof settings === 'object' && settings !== null ? Object.keys(settings) : []);

/** The keys of a SKILL.md's frontmatter a Skill's spec carries. */
const SKILL_KEYS: ReadonlySet<string> = new Set([...PICKED, 'preload']);

/**
 * The frontmatter keys of a definition's page its spec does not carry, with their values: a write by the spec never says one, so an edit
 * that changes one would be lost. None of a page whose frontmatter does not read, as a write finds none there to keep.
 * @param kind The kind of the definition.
 * @param page The page's text.
 */
export function keysUncarried(kind: EditableKind, page: string) {
  const kept = (key: string) => (kind === 'Skill' ? !SKILL_KEYS.has(key) : CLAUDE_CODE_IGNORED.includes(key));
  const others =
    kind === 'Workflow'
      ? workflowPageParts(page).others
      : Object.fromEntries(Object.entries(said(page)?.keys ?? {}).filter(([key]) => kept(key)));
  return others satisfies Readonly<Record<string, unknown>> as Readonly<Record<string, unknown>>;
}
