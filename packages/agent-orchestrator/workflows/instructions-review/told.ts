/**
 * `node told.ts --factory <factory> --out <folder>` — what each step of a factory's workflows is told, gathered for the instructions
 * review, with the problems a script can see.
 *
 * Reads, with `nemia get … -o json` run in the current folder, the factory's list of workflows, each workflow but Nemia's own as it is
 * served (its steps resolved: the agent's words, the factory's rules, the step's own words, its fence, its checks, its closeout's schema)
 * and each skill a step is given, those the factory's home offers to all included.
 * Writes each text once under `<folder>`: `rules.md`, `agents/<agent>.md`, `skills/<skill>.md` and `steps/<workflow>.<step>.md`, the last
 * naming the others its step reads. Prints the files to read, then the leads (`leadsOf`), each with where it is and what it says.
 *
 * A lead is not a finding: "never run `git push`" beside a fence that refuses `git push` agrees with it. Whoever runs this judges each.
 * It writes nothing but under `<folder>`. Exits 1, saying why, where an argument is missing or the factory or one of its workflows does
 * not read; a skill that does not read is said as a lead, since a step told to load it would meet the same.
 */
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';

/** One text a step is told: where it comes from (`agent builder`, `rules`, `step build/design`, `skill look`) and its words. */
export type Text = { from: string; words: string };

/** One step as it is told: its texts, and what bounds it. */
export type Told = {
  step: string;
  agent: string;
  texts: Text[];
  /** Its permission mode, as the fence says it; null where none is said. */
  mode: string | null;
  /** The tools it is limited to; null where it has them all. */
  tools: string[] | null;
  denied: string[];
  skills: string[];
  checks: string[];
};

/** Something a script can see that may be wrong: its kind, the steps it reaches, where the words are, and what it says. */
export type Lead = { kind: 'refused' | 'not-refused' | 'missing' | 'twice'; steps: string[]; from: string; says: string };

/** The harness's tools a step's `tools:` list can leave out. */
const TOOLS = ['Read', 'Grep', 'Glob', 'Bash', 'Edit', 'Write', 'Skill', 'Agent', 'WebFetch', 'WebSearch', 'NotebookEdit'];

/** The code spans of `words`, outside its fenced blocks, a span that wraps onto the next line joined. */
const spansOf = (words: string) =>
  [...words.replace(/^```[\s\S]*?^```/gm, '').matchAll(/`([^`]+)`/g)].map((m) => (m[1] ?? '').replace(/\s+/g, ' ').trim());

/** The sentences of `words`, each on one line, a list's marker left out. */
const sentencesOf = (words: string) =>
  words
    .split(/\n\s*\n|\n(?=\s*(?:[-*]|\d+\.)\s)|(?<=[.:;!?])\s+(?=[A-Z`*])/)
    .map((s) =>
      s
        .replace(/\s+/g, ' ')
        .trim()
        .replace(/^(?:[-*]|\d+\.) /, ''),
    )
    .filter((s) => s !== '');

/**
 * Whether the deny `rule` reaches `call`, a command as it is typed or a tool's name: `Bash(x:*)` a command that is `x` or starts with it,
 * a `*` any run of characters, a bare name the tool itself. A rule on paths (`Read(…)`, `Edit(…)`) reaches no command.
 */
export function reaches(rule: string, call: string) {
  const bash = /^Bash\(([\s\S]*)\)$/.exec(rule);
  if (!bash) return rule === call;
  const body = bash[1] ?? '';
  const prefix = body.endsWith(':*') ? body.slice(0, -2) : undefined;
  if (prefix !== undefined && !prefix.includes('*')) return call === prefix || call.startsWith(`${prefix} `);
  const glob = (prefix === undefined ? body : `${prefix}*`).split('*').map((s) => s.replace(/[.+?^${}()|[\]\\]/g, '\\$&'));
  return new RegExp(`^${glob.join('[\\s\\S]*')}$`).test(call);
}

/** The programs whose names open a command in what a step is told: what tells a command from any other code span. */
const PROGRAM = /^(?:nemia|git|gh|npm|npx|node|curl|docker|sed|awk|python3?|cd|rm|mv|cp|kill|pkill|killall|timeout)(?: |$)/;

/** Whether `span` is a call a fence could refuse: a command, a harness's tool or an MCP server's tool. */
const isCall = (span: string) => PROGRAM.test(span) || TOOLS.includes(span) || /^mcp__\w+$/.test(span);

/**
 * Whether the fence of `told` refuses `call`: a deny reaches it, or its list of tools leaves the tool out. A program named alone
 * (`pkill`) is refused where a deny reaches it with an argument.
 */
const refuses = (told: Told, call: string) => {
  const tool = TOOLS.includes(call) ? call : PROGRAM.test(call) ? 'Bash' : undefined;
  const typed = tool === 'Bash' && !call.includes(' ') ? [call, `${call} x`] : [call];
  return told.denied.some((rule) => typed.some((one) => reaches(rule, one))) || (tool !== undefined && told.tools !== null && !told.tools.includes(tool));
};

/** A sentence that says a call is refused: by the fence, or with nobody named. */
const SAYS_REFUSED = /\bfence\b|\b(?:is|are|be) (?:refused|denied)\b/i;

/** The file or folder a span names, or undefined: a path of two parts or more, with no placeholder, pattern or space in it. */
const pathIn = (span: string) =>
  /^(?:\.\/)?[\w.@-]+(?:\/[\w.@-]+)+\/?$/.test(span) ? span.replace(/^\.\//, '').replace(/\/$/, '') : undefined;

/**
 * What is there for a text to name: whether `path` is in the repository (undefined where that cannot be told, its first folder not being
 * the repository's), its npm scripts (null where there is no repository), and the skills that read.
 */
export type There = { path: (p: string) => boolean | undefined; scripts: ReadonlySet<string> | null; skills: ReadonlySet<string> };

/**
 * The leads in what the steps are told: a call a step's words name and its fence refuses (`refused`); a call its words say is refused and
 * no deny of it reaches, on a step that is not on `dontAsk`, where every call off the allow list is refused (`not-refused`); a file, an
 * npm script or a skill that is not there (`missing`); and one sentence of 80 characters or more that two texts of a step both say
 * (`twice`). Each is said once, with every step it reaches.
 */
export function leadsOf(steps: readonly Told[], there: There) {
  const found = new Map<string, Lead>();
  for (const told of steps)
    for (const { kind, from, says } of [...fenceLeads(told), ...missingLeads(told, there), ...twiceLeads(told)]) {
      const key = JSON.stringify([kind, from, says]);
      const had = found.get(key);
      if (had === undefined) found.set(key, { kind, steps: [told.step], from, says });
      else if (!had.steps.includes(told.step)) had.steps.push(told.step);
    }
  return [...found.values()];
}

/** A lead of one step, before the steps it reaches are gathered. */
type StepLead = Omit<Lead, 'steps'>;

/** The calls `told` names that its fence refuses, and those it says are refused that no deny of it reaches. */
const fenceLeads = (told: Told) =>
  told.texts.flatMap(({ from, words }) => [
    ...spansOf(words)
      .filter((span) => isCall(span) && refuses(told, span))
      .map((span) => ({ kind: 'refused', from, says: `names \`${span}\`, which the step's fence refuses` }) satisfies StepLead),
    ...(told.mode === 'dontAsk' ? [] : sentencesOf(words).filter((sentence) => SAYS_REFUSED.test(sentence))).flatMap((sentence) =>
      spansOf(sentence)
        .filter((span) => isCall(span) && !refuses(told, span))
        .map(
          (span) => ({ kind: 'not-refused', from, says: `no deny of the step reaches \`${span}\`: “${sentence}”` }) satisfies StepLead,
        ),
    ),
  ]);

/** The files, npm scripts and skills `told` and its checks name that are not there. */
const missingLeads = (told: Told, there: There) => [
  ...told.texts.flatMap(({ from, words }) =>
    missingIn(spansOf(words), there).map((says) => ({ kind: 'missing', from, says }) satisfies StepLead),
  ),
  ...missingIn(told.checks, there).map((says) => ({ kind: 'missing', from: `a check of ${told.step}`, says }) satisfies StepLead),
  ...told.skills
    .filter((skill) => !there.skills.has(skill))
    .map(
      (skill) =>
        ({
          kind: 'missing',
          from: `step ${told.step}`,
          says: `is given the skill ${skill}, whose words do not read by that name: find where it is kept`,
        }) satisfies StepLead,
    ),
];

/** The sentences of 80 characters or more that two texts of `told` both say, each where it is said again. */
const twiceLeads = (told: Told) => {
  const said = told.texts.flatMap(({ from, words }) => sentencesOf(words).map((sentence) => ({ from, sentence })));
  const first = new Map<string, string>();
  for (const { from, sentence } of said) if (!first.has(sentence)) first.set(sentence, from);
  return said
    .filter(({ from, sentence }) => sentence.length >= 80 && first.get(sentence) !== from)
    .map(({ from, sentence }) => ({ kind: 'twice', from, says: `${first.get(sentence) ?? 'another text'} says it too: “${sentence}”` }) satisfies StepLead);
};

/** What `spans` name that is not there: a file or a folder, and an npm script. */
const missingIn = (spans: readonly string[], there: There) =>
  spans.flatMap((span) => {
    const at = pathIn(span);
    const scripts = there.scripts;
    return [
      ...(at !== undefined && there.path(at) === false ? [`names ${at}, which is not in the repository`] : []),
      ...(scripts === null
        ? []
        : [...span.matchAll(/\bnpm run ([a-z][\w:-]*)/g)].flatMap((m) =>
            scripts.has(m[1] ?? '') ? [] : [`names \`npm run ${m[1]}\`, which no package.json has`],
          )),
    ];
  });

/** A named check, as its list is served: a shell line it runs or a condition it waits on, and the checks it waits for. */
type ServedCheck = { name: string; run?: string; condition?: string; after?: string[] };

/** The named checks `checks`, read from the text their list is served as. */
const checksOf = (checks: string | null | undefined) => (checks ? (JSON.parse(checks) as ServedCheck[]) : []);

/** A step as `nemia get workflows/<w> -o json` serves it, the fields read here. */
type ServedStep = {
  name: string;
  /** The schema its closeout declares, where it declares one. */
  output?: { schema?: unknown } | null;
  spec: {
    kind?: string | null;
    permissionMode?: string | null;
    tools?: string[] | null;
    disallowedTools?: string[] | null;
    allowedTools?: string[] | null;
    model?: string | null;
    effort?: string | null;
    place?: string | null;
    /** The named checks, a list written as text. */
    checks?: string | null;
    check?: string | null;
  };
  layers: null | {
    agent: string | null;
    instructions: string | null;
    custom: string | null;
    factory: string | null;
    policy: string | null;
    task: string | null;
    agentSkills: string[];
    addedSkills: string[];
  };
};

/**
 * The step `served` of `workflow` as it is told, with the skills `offered` to every step, its skills' words taken from `skills`; undefined
 * for a step no agent is told: a command, a program or a wait.
 */
export function toldOf(workflow: string, served: ServedStep, skills: ReadonlyMap<string, string>, offered: readonly string[] = []) {
  const { layers, spec } = served;
  if (layers === null || layers.agent === null || spec.kind === 'command') return undefined;
  const step = `${workflow}/${served.name}`;
  const given = [...new Set([...layers.agentSkills, ...layers.addedSkills, ...offered])];
  const texts = [
    { from: `agent ${layers.agent}`, words: layers.instructions },
    { from: `custom instructions of ${layers.agent}`, words: layers.custom },
    { from: 'rules', words: layers.factory },
    { from: `step ${step}`, words: [layers.policy, layers.task].filter(Boolean).join('\n\n') },
    ...given.map((name) => ({ from: `skill ${name}`, words: skills.get(name) ?? null })),
  ].flatMap(({ from, words }) => (words ? [{ from, words }] : []));
  return {
    step,
    agent: layers.agent,
    texts,
    mode: spec.permissionMode ?? null,
    tools: spec.tools?.length ? spec.tools : null,
    denied: spec.disallowedTools ?? [],
    skills: given,
    checks: [...(spec.check ? [spec.check] : []), ...checksOf(spec.checks).flatMap((c) => (c.run ? [c.run] : []))],
  } satisfies Told;
}

/** The file a text is written in, under the out folder: one a text, whichever steps read it. */
const fileOf = (from: string) => {
  const name = from.replace(/^custom instructions of /, 'custom ').replace(/^(agent|skill|step) /, '$1s/');
  return `${name.replace(/[^\w/.-]+/g, '-').replace(/^steps\/([^/]+)\//, 'steps/$1.')}.md`;
};

/** The checks of a step, a line each: its name, the checks it waits for, and the line it runs or the condition it waits on. */
const checkLines = (spec: ServedStep['spec']) => [
  ...(spec.check ? [`- ${spec.check}`] : []),
  ...checksOf(spec.checks).map(
    ({ name, run, condition, after }) =>
      `- ${name}${after?.length ? `, after ${after.join(', ')}` : ''}: ${run ?? `waits on the condition ${condition ?? '(none named)'}`}`,
  ),
];

/** The file of the step `told`: its own words, then what bounds it and the other texts it reads. */
const stepFile = (told: Told, { spec, output }: ServedStep) =>
  [
    `# ${told.step}`,
    `Agent ${told.agent}, ${spec.model ?? 'the default model'}, effort ${spec.effort ?? 'the default'}, place ${spec.place ?? 'none'}.`,
    `It also reads: ${told.texts
      .filter((t) => !t.from.startsWith('step '))
      .map((t) => fileOf(t.from))
      .join(', ')}.`,
    `## Its own words\n\n${told.texts.find((t) => t.from.startsWith('step '))?.words ?? '(none)'}`,
    `## Its fence\n\nPermission mode: ${told.mode ?? 'the default'}. Tools: ${told.tools?.join(', ') ?? 'all'}.`,
    `Denied:\n${told.denied.map((d) => `- ${d}`).join('\n') || '(nothing)'}`,
    `Allowed without asking:\n${(spec.allowedTools ?? []).map((d) => `- ${d}`).join('\n') || '(nothing listed)'}`,
    `## Its checks\n\n${checkLines(spec).join('\n') || '(none)'}`,
    `## What it signs off with, beside the usual closeout\n\n${output?.schema ? JSON.stringify(output.schema, null, 1) : '(nothing more)'}`,
  ].join('\n\n') + '\n';

/** A reason the script stops: said on stderr, exit 1. */
class Refusal extends Error {}

/** `nemia get <what> -o json`, parsed; refuses, with what nemia said, where it fails. */
function got(what: string, factory?: string) {
  const args = ['get', what, ...(factory === undefined ? [] : ['-n', factory]), '-o', 'json'];
  const ran = spawnSync('nemia', args, { encoding: 'utf8', timeout: 60_000, maxBuffer: 64 << 20 });
  if (ran.status !== 0) throw new Refusal(`nemia ${args.join(' ')} failed: ${(ran.stderr || ran.error?.message) ?? `exit ${ran.status}`}`);
  return JSON.parse(ran.stdout) as { spec: Record<string, unknown>; status: Record<string, unknown> };
}

/** What is in the repository the current folder is a checkout of, by git's file list; nothing can be told where it is none. */
function repositoryHere() {
  const ls = spawnSync('git', ['ls-files', '-z'], { encoding: 'utf8', maxBuffer: 64 << 20 });
  if (ls.status !== 0) return { path: () => undefined, scripts: null } satisfies Omit<There, 'skills'>;
  const files = ls.stdout.split('\0').filter(Boolean);
  const paths = new Set(files.flatMap((f) => f.split('/').map((_, i, parts) => parts.slice(0, i + 1).join('/'))));
  const scripts = new Set(
    files
      .filter((f) => path.basename(f) === 'package.json')
      .flatMap((f) => Object.keys((JSON.parse(fs.readFileSync(f, 'utf8')) as { scripts?: object }).scripts ?? {})),
  );
  return {
    path: (p: string) => (paths.has(p) || fs.existsSync(p) ? true : paths.has(p.split('/')[0] ?? '') ? false : undefined),
    scripts: scripts.size === 0 ? null : scripts,
  } satisfies Omit<There, 'skills'>;
}

/**
 * The words of the skill `name` of `factory`: as the api serves it, else, for one named by the folder it is under (`apps/web:theme`), its
 * file in the repository here; undefined where neither reads.
 */
function skillWords(name: string, factory: string) {
  const [folder, own] = name.split(':');
  const file = own === undefined ? undefined : path.join(folder ?? '', '.claude', 'skills', own, 'SKILL.md');
  if (file !== undefined && fs.existsSync(file)) return fs.readFileSync(file, 'utf8');
  try {
    const body = got(`skills/${name}`, factory).spec.body;
    return typeof body === 'string' ? body : undefined;
  } catch (err) {
    if (err instanceof Refusal) return undefined;
    throw err;
  }
}

/** The skills the home of `factory` offers to every step, by name. */
const homeSkills = (factory: string) =>
  ((got('skills', factory) as unknown as { items: Array<{ metadata: { name: string }; status: { heldIn?: string | null } }> }).items ?? [])
    .filter((skill) => skill.status.heldIn === 'home')
    .map((skill) => skill.metadata.name);

/** Runs the script on `argv`. */
function main(argv: readonly string[]) {
  const valueOf = (flag: string) => (argv.includes(flag) ? argv[argv.indexOf(flag) + 1] : undefined);
  const [factory, out] = [valueOf('--factory'), valueOf('--out')];
  if (!factory || !out) throw new Refusal('say the factory and a folder to write in: node told.ts --factory <factory> --out <folder>');
  const workflows = (got(`factories/${factory}`).spec.workflows ?? []) as string[];
  const served = workflows.flatMap((workflow) => {
    const { status } = got(`workflows/${workflow}`, factory);
    const steps = status.origin === 'builtin' ? [] : ((status.steps ?? []) as ServedStep[]);
    return steps.map((step) => ({ workflow, step }));
  });
  const offered = homeSkills(factory);
  const named = new Set(offered.concat(served.flatMap(({ step }) => [...(step.layers?.agentSkills ?? []), ...(step.layers?.addedSkills ?? [])])));
  const skills = new Map([...named].flatMap((name) => ((words) => (words === undefined ? [] : [[name, words] as const]))(skillWords(name, factory))));
  const told = served.flatMap(({ workflow, step }) => {
    const one = toldOf(workflow, step, skills, offered);
    return one === undefined ? [] : [{ one, step }];
  });
  const files = new Map<string, string>();
  for (const { one, step } of told)
    for (const text of one.texts) files.set(fileOf(text.from), text.from.startsWith('step ') ? stepFile(one, step) : text.words);
  for (const { one, step } of told) if (!one.texts.some((t) => t.from.startsWith('step '))) files.set(fileOf(`step ${one.step}`), stepFile(one, step));
  for (const [file, text] of files) {
    fs.mkdirSync(path.dirname(path.join(out, file)), { recursive: true });
    fs.writeFileSync(path.join(out, file), text);
  }
  const leads = leadsOf(
    told.map((t) => t.one),
    { ...repositoryHere(), skills: new Set(skills.keys()) },
  );
  const lines = [
    `${told.length} steps of ${new Set(served.map((s) => s.workflow)).size} workflows. Read, under ${out}:`,
    ...[...files].sort(([a], [b]) => a.localeCompare(b)).map(([file, text]) => `- ${file} (${text.length} characters)`),
    '',
    `${leads.length} leads, each to judge: a lead is not a finding.`,
    ...leads.map((l) => `- [${l.kind}] ${l.from}, told to ${l.steps.join(', ')}: ${l.says}`),
  ];
  process.stdout.write(`${lines.join('\n')}\n`);
}

if (import.meta.main)
  try {
    main(process.argv.slice(2));
  } catch (err) {
    if (!(err instanceof Refusal)) throw err;
    process.stderr.write(`${err.message}\n`);
    process.exitCode = 1;
  }
