import type { AgentAddOfferOf, AgentRemoveOf } from '../../contracts/agent-add.contract.ts';
import type { HarnessModels } from './api/models.ts';
import type { AgentListing, AgentRoleKey } from './api/agents.ts';
import type { KeyForm } from './api/builder.ts';
import { BESIDE_KEYS, besideFileFor, NOTHING_BESIDE, type Beside, type BesideFile, type BesideKey } from './api/library.ts';
import { remoteRefuses } from './builder.ts';

/**
 * The role keys, in the package's order (`AGENT_KEYS` less `AGENT_OWN_KEYS`: role, description, skills, harnessPrompt, mcp): the order an
 * agent's file writes them.
 */
export const ROLE_KEYS: readonly AgentRoleKey[] = [
  'harness',
  'model',
  'effort',
  'context',
  'permissionMode',
  'sandbox',
  'tools',
  'disallowedTools',
  'allowedTools',
  'remote',
  'output',
  'view',
  'gateView',
];

/** What each role key is called on the form. */
export const KEY_LABELS: Readonly<Record<AgentRoleKey, string>> = {
  harness: 'Harness',
  model: 'Model',
  effort: 'Effort',
  context: 'Context',
  permissionMode: 'Permission mode',
  sandbox: 'Sandbox',
  tools: 'Tools',
  disallowedTools: 'Denied tools',
  allowedTools: 'Allowed without asking',
  remote: 'Remote',
  output: 'Result schema',
  view: 'View',
  gateView: 'Gate view',
};

/**
 * An agent's form as it is being edited: each field as typed, `''` for a key unset. `texts` is the text of each file
 * beside it, its result schema's and its views', and `was` what each file held when read — one is sent with a save only when it changed.
 * `skills` — the skills its sessions are given, by name, which its card is generated from — `harnessPrompt` and `mcp`, the MCP servers its
 * sessions load, are its own lines as typed. None of
 * those is a role key.
 */
export type AgentForm = {
  name: string;
  role: string;
  description: string;
  keys: Record<AgentRoleKey, string>;
  body: string;
  texts: Record<BesideKey, string>;
  was: Beside;
  skills: string;
  harnessPrompt: string;
  mcp: string;
};

/** The text of each file, empty for none. */
const textsOf = (was: Beside) => ({
  output: was.output?.text ?? '',
  view: was.view?.text ?? '',
  gateView: was.gateView?.text ?? '',
});

/**
 * A form for a new agent, or for the agent `listing` as it reads.
 * @param listing The agent as the api lists it, or null for a new agent.
 */
export function formOf(listing: AgentListing | null) {
  const keys = Object.fromEntries(ROLE_KEYS.map((key) => [key, listing?.keys[key] ?? ''])) as Record<AgentRoleKey, string>;
  const was = listing?.beside ?? NOTHING_BESIDE;
  return {
    name: listing?.name ?? '',
    role: listing?.role ?? '',
    description: listing?.description ?? '',
    keys,
    body: listing?.body ?? '',
    texts: textsOf(was),
    was,
    skills: listing?.skills ?? '',
    harnessPrompt: listing?.harnessPrompt ?? '',
    mcp: listing?.mcp ?? '',
  };
}

/**
 * The file a new schema or view of the agent is written to when the form names none: beside the agent, after it.
 * @param name The agent's name as typed; an empty one gives `agent`.
 * @param key The key that names the file.
 */
export const agentFileFor = (name: string, key: BesideKey) => besideFileFor(name.trim() || 'agent', key);

/** The words `harnessPrompt:` takes, as the package's `HARNESS_PROMPTS` has them; `''` on the form is none, which is `keep`. */
export const HARNESS_PROMPTS = ['keep', 'no-coding', 'replace'] as const;

/**
 * The files beside the agent as a save sends them, and the keys that name them. A text with no file named is given one after the agent,
 * and travels only when it or the file's name changed since it was read — one another agent shares is then left alone. A key whose box
 * held a text and is now empty is unset, unless another file is named by hand; one whose file was not read keeps its line.
 */
function besideOf(form: AgentForm) {
  const keys: Partial<Record<BesideKey, string | null>> = {};
  const beside: Partial<Record<BesideKey, BesideFile>> = {};
  for (const key of BESIDE_KEYS) {
    const named = form.keys[key].trim();
    const text = form.texts[key].trim();
    const was = form.was[key];
    if (!text) {
      keys[key] = was?.text.trim() && named === was.file ? null : named || null;
      continue;
    }
    const file = named || agentFileFor(form.name, key);
    keys[key] = file;
    if (was?.file !== file || was.text.trim() !== text) beside[key] = { file, text: form.texts[key] };
  }
  return { keys, beside };
}

/**
 * The draft a save sends: each field trimmed, an empty one unset (null), with the files beside the agent that changed (`besideOf`).
 * Nothing is judged here that the package judges on save.
 * @param form The agent's form as it is being edited.
 */
export function draftOf(form: AgentForm) {
  const keys = Object.fromEntries(ROLE_KEYS.map((key) => [key, form.keys[key].trim() || null])) as Record<AgentRoleKey, string | null>;
  const files = besideOf(form);
  return {
    name: form.name.trim(),
    role: form.role.trim() || null,
    description: form.description.trim() || null,
    skills: form.skills.trim() || null,
    harnessPrompt: form.harnessPrompt.trim() || null,
    mcp: form.mcp.trim() || null,
    keys: { ...keys, ...files.keys },
    body: form.body,
    beside: files.beside,
  };
}

/**
 * Whether the form says something other than `listing`, as read: what the Save button waits for.
 * @param form The agent's form as it is being edited.
 * @param listing The agent as read, or null for a new agent.
 */
export function edited(form: AgentForm, listing: AgentListing | null) {
  return JSON.stringify(draftOf(form)) !== JSON.stringify(draftOf(formOf(listing)));
}

/**
 * The words a key may take on the harness the agent names, from the step form's keys (`KeyForm`): effort and permission mode depend on the
 * harness, and an agent that names none runs on the default one. Null for a key typed as free text.
 * @param form The step form's keys as the api gives them, or undefined while they load.
 * @param key The role key asked about.
 * @param harness The harness the agent names, as typed; empty for the default one.
 */
export function choicesOf(form: KeyForm | undefined, key: AgentRoleKey, harness: string) {
  const field = form?.keys.find((k) => k.key === key);
  if (!field) return null;
  const on = harness.trim() || form!.defaultHarness;
  if (field.byHarness) return field.byHarness[on] ?? null;
  return field.choices;
}

/**
 * Whether the harness the agent names has the key at all: a key whose words are the harness's is had only on a harness that has some. Each
 * harness has one fence — Claude Code its `permissionMode`, codex its `sandbox` — and the form draws the other only where it is written, as
 * free text, to be taken off. A remote A2A agent has none of the keys the package refuses on it (`remoteRefuses`). Any other harness the
 * form does not know is not judged here: its keys are typed, and the package judges them on save.
 * @param form The step form's keys as the api gives them, or undefined while they load.
 * @param key The role key asked about.
 * @param harness The harness the agent names, as typed; empty for the default one.
 */
export function hasKey(form: KeyForm | undefined, key: AgentRoleKey, harness: string) {
  const field = form?.keys.find((k) => k.key === key);
  const on = harness.trim() || (form?.defaultHarness ?? '');
  if (form && remoteRefuses(form, key, on)) return false;
  if (!field?.byHarness) return true;
  const known = form!.keys.find((k) => k.key === 'harness')?.choices ?? [];
  return Object.hasOwn(field.byHarness, on) || !known.includes(on);
}

/**
 * A key's line of meaning, as the package says it for a step's key of the same name.
 * @param form The step form's keys as the api gives them, or undefined while they load.
 * @param key The role key asked about.
 */
export const meaningOf = (form: KeyForm | undefined, key: AgentRoleKey) => form?.keys.find((k) => k.key === key)?.meaning ?? null;

/**
 * The skills line as the names it gives, in its order: split on commas, each trimmed, an empty one dropped.
 * @param line A comma-separated line as typed: the skills line, or a tools line read the same way.
 */
export const skillList = (line: string) =>
  line
    .split(',')
    .map((name) => name.trim())
    .filter(Boolean);

/**
 * Names as the skills line writes them: `review-a-change, write-a-note`.
 * @param names The names, in the order they are written.
 */
export const skillLine = (names: readonly string[]) => names.join(', ');

/**
 * The skills line with `name` given last, once: a name it gives already leaves it as it was.
 * @param line The skills line as typed.
 * @param name The skill's name to give.
 */
export const withSkill = (line: string, name: string) => (skillList(line).includes(name) ? line : skillLine([...skillList(line), name]));

/**
 * The skills line without `name`.
 * @param line The skills line as typed.
 * @param name The skill's name to take off.
 */
export const withoutSkill = (line: string, name: string) => skillLine(skillList(line).filter((given) => given !== name));

/**
 * Why the skills given reach nothing, as the package refuses it on save — `tools:` set without `Skill`, or `Skill` denied — or null. A tool
 * is read as the package reads it, one entry of the comma-separated list, exactly `Skill`.
 * @param form The form's skills line and its keys, its tools and its deny rules read.
 */
export function skillToolGap(form: Pick<AgentForm, 'skills' | 'keys'>) {
  if (!skillList(form.skills).length) return null;
  const tools = skillList(form.keys.tools);
  if (form.keys.tools.trim() && !tools.includes('Skill')) return 'tools';
  if (skillList(form.keys.disallowedTools).includes('Skill')) return 'disallowedTools';
  return null;
}

/**
 * `tools:` with `Skill` added last.
 * @param tools The `tools:` line as typed.
 */
export const toolsWithSkill = (tools: string) => skillLine([...skillList(tools), 'Skill']);

/**
 * `disallowedTools:` with `Skill` taken off.
 * @param denied The deny line as typed.
 */
export const deniedWithoutSkill = (denied: string) => skillLine(skillList(denied).filter((tool) => tool !== 'Skill'));

/**
 * What each `harnessPrompt:` word does, as the form offers it: a plain choice, what it costs or drops, and whether it is kept behind For
 * experts. Claude Code's own prompt is about 6.5k tokens, cached across turns; `no-coding` drops its coding section, about 750 of them;
 * `replace` drops the lot, safety rules included, leaving the agent's instructions alone.
 */
export const HARNESS_PROMPT_CHOICES: ReadonlyArray<{
  value: (typeof HARNESS_PROMPTS)[number];
  label: string;
  says: string;
  expert: boolean;
}> = [
  {
    value: 'keep',
    label: 'Code and files',
    says: "Claude Code's full prompt, about 6.5k tokens, cached.",
    expert: false,
  },
  {
    value: 'no-coding',
    label: 'No code',
    says: 'Without its coding section: about 750 tokens fewer.',
    expert: false,
  },
  {
    value: 'replace',
    label: 'Mine only',
    says: 'Drops its safety rules too. Only when asked.',
    expert: true,
  },
];

/**
 * The word a form's harness prompt is drawn as: unset is `keep`, which is what a session runs with.
 * @param value The form's harness prompt as typed; empty for unset.
 */
export const harnessPromptShown = (value: string) => value.trim() || 'keep';

/**
 * The form's harness prompt once `picked` is chosen, from `was`, what the file said as read. `keep` is written only where it was: an agent
 * whose file said nothing, or `keep`, gets back what it said, and one moved to `keep` from another word is left unset, which is `keep` —
 * so picking a choice and then `keep` again is no edit.
 * @param picked The word chosen, one of `HARNESS_PROMPTS`.
 * @param was What the agent's file said of its harness prompt as read; empty for nothing.
 */
export function pickHarnessPrompt(picked: string, was: string) {
  if (picked !== 'keep') return picked;
  return was.trim() === 'keep' ? was : '';
}

/** The form an agent's page kept across a copy of a skill: the key it is drawn under, and the version the copy moved the agent to. */
export type KeptForm = { key: string; version: string };

/**
 * The key an agent's form is drawn under. It is the agent's version, so a save, or a change made elsewhere, draws the file as it now reads,
 * and a save goes back against that version. The one exception is the version the page's own copy of a skill moved it to (`kept`): an agent
 * whose `skills:` names the copied skill is versioned by that skill too, and the form a person is typing in stays, to be saved against it.
 * @param version The agent's version as it reads now.
 * @param kept The form the page kept across a copy of a skill, or null when it keeps none.
 */
export const formKeyOf = (version: string, kept: KeptForm | null) => (kept && kept.version === version ? kept.key : version);

/**
 * What the page keeps once its copy of a skill is written: the form under `key`, at the version the agent reads at now (`now`) — but only
 * when its file and the files beside it read as they did when the form was drawn (`was`). A change to either since is someone else's, and
 * the form is drawn again from it, as for any other change, rather than saved over it.
 * @param was The agent's file and those beside it as they read when the form was drawn.
 * @param now The agent as it reads once the copy is written, its version included.
 * @param key The key the form is drawn under.
 */
export function keptAfterCopy(
  was: Pick<AgentListing, 'source' | 'beside'>,
  now: Pick<AgentListing, 'source' | 'beside' | 'version'>,
  key: string,
) {
  if (now.source !== was.source || JSON.stringify(now.beside) !== JSON.stringify(was.beside)) return null;
  return { key, version: now.version };
}

/**
 * What the page keeps once a save has been read back: the form a copy kept is let go only when the agent reads at another version than the
 * one the copy moved it to (`now`), which the save's own read brings. Let go before that read lands, the form would be drawn again from the
 * file as it was before the save, and would stay so where the read failed.
 * @param kept The form a copy kept, or null when the page keeps none.
 * @param now The agent's version as read back, or undefined before that read lands.
 */
export const keptAfterSave = (kept: KeptForm | null, now: string | undefined) =>
  kept && now !== undefined && now !== kept.version ? null : kept;

/**
 * A save settled, in the order the page must see it: moved to the new name first, when it was renamed — the old one, read again, is gone —
 * then every read the write changes read again, and only then what the page kept for the old version let go (`release`). A form a copy of a
 * skill kept is drawn under a key of its own until then, so the person's saved edit stays on the page rather than the file as it was.
 */
export async function settleSave({
  rename,
  invalidate,
  release,
}: {
  rename?: () => Promise<unknown>;
  invalidate: () => Promise<unknown>;
  release: () => void;
}) {
  if (rename) await rename();
  await invalidate();
  release();
}

/** What a try is, said on the agent's Try panel in one line: the fence is the try's, held to its folder inside the agent's own. */
export const TRY_FENCE = 'Fenced to its own folder';

/** How a try runs, beside the fence: the keys its step says, never wider than the agent's own. */
export const TRY_TERMS = 'dontAsk, Edit(**), $1 at most';

/**
 * The latest try of an agent among the runs, by when it was made; undefined when it has none.
 * @param runs The runs listed, a try's carrying the agent it tries.
 * @param agent The agent's name.
 */
export function latestTryOf<T extends { try: { agent: string } | null; createdAt: string }>(runs: readonly T[], agent: string) {
  return runs
    .filter((run) => run.try?.agent === agent)
    .reduce<T | undefined>((latest, run) => (!latest || run.createdAt > latest.createdAt ? run : latest), undefined) satisfies
    | T
    | undefined;
}

/**
 * Why the Try button is not pressable, or null: an empty brief, or a try of the agent still moving — the api refuses both.
 * @param brief The brief as typed.
 * @param latest The agent's latest try, whether it still moves and its id, or undefined when it has none.
 */
export function tryHeld(brief: string, latest: { moving: boolean; id: string } | undefined) {
  if (latest?.moving) return `A try is still running (${latest.id}): one at a time.` satisfies string | null as string | null;
  if (!brief.trim()) return 'Write a brief to try it on.' satisfies string | null as string | null;
  return null satisfies string | null as string | null;
}

/**
 * The ids of the models `models` records for the harness an agent names, the default harness where it names none: undefined where no
 * list is recorded for it, and then its model is free text, not checked.
 * @param models What the api serves of each harness's list; undefined while it is read or where it was not.
 * @param harness The harness the agent names, as typed; empty for the default one.
 * @param defaultHarness The harness an agent that names none runs on.
 */
export function modelIdsOf(models: HarnessModels | undefined, harness: string, defaultHarness: string | undefined) {
  const on = harness.trim() || defaultHarness;
  return models?.harnesses.find((h) => h.harness === on)?.models.map((m) => m.id);
}

/**
 * What the Add box does with an agent of your library: offers it, or says why not — the factory has added it already, its file does not
 * read, or the factory has an agent of its own of that name, which a step naming it finds first (`AgentAddOffer`).
 * @param agent The library's agent: its name and why its file does not read.
 * @param added The names of the agents the factory has added.
 * @param own The names of the factory's own agents.
 */
export const agentAddOfferOf: AgentAddOfferOf = (agent, added, own) => {
  if (added.includes(agent.name)) return { kind: 'added' };
  if (agent.error !== null) return { kind: 'refused' };
  if (own.includes(agent.name)) return { kind: 'shadowed' };
  return { kind: 'add' };
};

/**
 * Whether an added agent has Remove, or is kept because a step of the factory runs it; an add the library no longer holds always has
 * Remove, which is its fix.
 * @param row The add: what it is in the factory, and whether a step of the factory runs the agent.
 */
export const agentRemoveOf: AgentRemoveOf = (row) =>
  row.runs && row.state !== 'missing' ? { kind: 'kept', why: 'runs' } : { kind: 'remove' };
