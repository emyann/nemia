/**
 * What ships with Nemia (`nemia/`) is any factory's, never this repository's: her instruction and her skills name no agent of this
 * repository's team, no file of its own, no playbook of its operator and none of its owner's settings, and each skill her instruction and
 * her skills name is one she ships, under `nemia/skills/`, its `name:` its folder's, read as Claude Code reads her plugin. "Gate" names a
 * step's gate alone (`gateWordsIn`), but in her generated verbs skill and its tools.md, whose words are the command table's and the
 * Api's. Her skills and her instruction keep their sections (`SECTIONS`), and the facts of her memory are said by the same names in
 * each file that writes or reads them (`FACTS`). Where her instruction tells her to act on a line of the feed, it names the words that
 * line shows her (`feedLineWords`)
 * beside the reason her selector asks for. Her plugin's agent is the file the keeper reads (`nemiaDefinition`), and it ships no MCP
 * server: the store's port serves her skills to a session outside it. Nothing of it hands her a way to the api but a verb: no shell's
 * HTTP client and no fetch (`aroundVerbsIn`). Each `nemia` line her files, the builtin skills (`skills/`) and the reviews' skills that
 * read what was declined give is one its command takes (`refusedLinesIn`), each skill her files read by name is one Nemia ships
 * (`unshippedIn`), each line of hers that answers with words says whose decision it was (`unsaidIn`), and her recap lists the decisions
 * and the answers that did not say by selectors of the feed, held to lines of it. No builtin skill names an agent of the team
 * (`teamIn`). Its wording is judged by a person at the landing step; this holds only what it names.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { REPO } from './team.ts';
import { FORMER_TEAM } from './team-names.baseline.ts';
import { DENIED, feedLineWords, upgraded } from '../src/feed/index.ts';
import { BUILTIN_SKILLS } from '../src/skills/read.store.ts';
import { skillFolders, skillRead } from '../src/skills/skills.store.ts';
import { CLI_VERBS } from '../src/command/command.ts';
import { TABLE } from '../src/command/commands.verb.ts';
import { type CommandWords, CommandRefused, parseArgv, type Spec } from 'objects';
import { WAITS_ON_PERSON } from '../src/retry/waits.ts';
import { SHIPPED_NEMIA, nemiaDefinition } from '../src/nemia/nemia.store.ts';
import { parseSelectors, selects } from '../src/watch/selector.ts';
import { BUILTIN_WORKFLOWS } from '../src/folder/folder.store.ts';

const SHIPPED = path.join(import.meta.dirname, '..', 'nemia');

/** Every file that ships with her, by its path under `nemia/`, with its text. */
const shipped = (dir = SHIPPED) =>
  new Map(
    fs
      .readdirSync(dir, { recursive: true, encoding: 'utf8' })
      .filter((f) => fs.statSync(path.join(dir, f)).isFile())
      .sort()
      .map((f) => [f.split(path.sep).join('/'), fs.readFileSync(path.join(dir, f), 'utf8')]),
  );

/** The nemia factory's team: the agent folders of sdlc, the template it runs on, and the agents that left it (`FORMER_TEAM`). */
const TEAM = [
  ...fs
    .readdirSync(path.join(REPO, 'packages', 'templates', 'sdlc', 'agents'), { withFileTypes: true })
    .filter((e) => e.isDirectory())
    .map((e) => e.name),
  ...FORMER_TEAM,
];

/** The settings of this repository's owner, which what ships must not say: their city, its zone and their cost line. */
const OWNER = ['Montreal', 'America/Montreal', 'EDT', '$80'];

/** The words of this repository that what ships must not say: its team, its operator's playbook, its docs, its owner's settings. */
const OURS = [...TEAM, 'playbook-operator', 'architecture.md', 'CLAUDE.md', 'features.md', ...OWNER];

/**
 * The words of `OURS` a shipped file says in another sense, each by its file, with why: her verbs skill's `tools.md` says the Api's own
 * words, and the Api names a volume's `CLAUDE.md` files, the harness's instruction files in any repository, never this one's doc; and the
 * instructions review's skill reads those files of the repository it reviews.
 */
const ANOTHER_SENSE: Readonly<Record<string, readonly string[]>> = {
  'skills/verbs/tools.md': ['CLAUDE.md'],
  'skills/judge-the-instructions/SKILL.md': ['CLAUDE.md'],
};

/** Where `files` say one of `OURS`, whole and in any case, but a word `ANOTHER_SENSE` gives its file: a line each, `<file>: <word>`. */
const oursIn = (files: Map<string, string>) =>
  [...files].flatMap(([file, text]) =>
    OURS.filter((word) => !(ANOTHER_SENSE[file] ?? []).includes(word))
      .filter((word) => new RegExp(`(?<![\\w$])${word.replace(/[-.*+?^${}()|[\]\\]/g, '\\$&')}(?![\\w$])`, 'i').test(text))
      .map((word) => `${file}: ${word}`),
  );

/** The skills `files` name, as "the `<name>` skill" says one: a line each, `<file>: <name>`. */
const skillsNamed = (files: Map<string, string>) =>
  [...files].flatMap(([file, text]) => [...text.matchAll(/`([a-z][a-z-]*)` skill/g)].map((m) => `${file}: ${m[1]}`));

test("what ships with Nemia names no agent of this repository's team, no doc of its own and no playbook of its operator", () => {
  assert.ok(TEAM.length > 0, 'the team is read');
  assert.deepEqual(oursIn(shipped()), []);
});

/** What sdlc's way of working says and no factory's need hold: its front door, its sprint, and the workflow the review replaced. */
const SDLC_WAYS = ['front door', 'sprint', 'janitor'];

test("what ships as a workflow names no agent of this repository's team, no doc of its own and none of sdlc's ways of working", () => {
  const files = shipped(BUILTIN_WORKFLOWS);
  assert.ok(files.has('stats-review/WORKFLOW.md'), 'the shipped workflows are read');
  const ways = [...files].flatMap(([file, text]) =>
    SDLC_WAYS.filter((word) => text.toLowerCase().includes(word)).map((word) => `${file}: ${word}`),
  );
  assert.deepEqual([...oursIn(files), ...ways], []);
});

test('REFUSED: a skill of hers that names an agent of the team, or the playbook, is named', () => {
  const files = new Map([
    ['skills/x/SKILL.md', `Commission ${TEAM[0].toUpperCase()} to read the stats.`],
    ['agents/nemia.md', 'Follow docs/playbook-operator.md.'],
  ]);
  assert.deepEqual(oursIn(files), [`skills/x/SKILL.md: ${TEAM[0]}`, 'agents/nemia.md: playbook-operator']);
});

test("REFUSED: a skill of hers that says the owner's settings is named for each", () => {
  const files = new Map([['skills/x/SKILL.md', 'Say times in Montreal; the line is $80 a card.']]);
  assert.deepEqual(oursIn(files), ['skills/x/SKILL.md: Montreal', 'skills/x/SKILL.md: $80']);
});

/** What a placeholder of a line stands for where its flag takes a form: an amount, a day, a number; any other stands for a word. */
const FILLED: Readonly<Record<string, string>> = { '<amount>': '5', '<from>': '2026-01-05', '<to>': '2026-01-12', '<n>': '1' };

/** Each `nemia` line `text` gives in backticks with something typed after its command, across line breaks, but one written as a usage. */
const linesIn = (text: string) =>
  [...text.replace(/\s+/g, ' ').matchAll(/`((?:npx )?(?:nemia|wf) [^`]+)`/g)]
    .map((m) => m[1] ?? '')
    .filter((line) => !/<verb>|[[\]]| …/.test(line));

/** Every command a line may name: the orchestrator's table, and the client's own verbs. */
const COMMANDS: readonly (Pick<CommandWords, 'name' | 'check'> & { readonly spec?: Spec })[] = [...TABLE, ...CLI_VERBS];

/** Whether the command `line` names does not take it; one that says the command's name alone is taken. */
function isRefused(line: string) {
  if (!line.startsWith('nemia ')) return true;
  const filled = line.replace(/<[^<>]+>/g, (said) => FILLED[said] ?? 'x');
  const [, ...argv] = (filled.match(/(?:[^\s"']|"[^"]*"|'[^']*')+/g) ?? []).map((word) => word.replace(/^["']|["']$/g, ''));
  const [command] = COMMANDS.filter((c) => c.name.split(' ').every((word, i) => argv[i] === word)).sort(
    (a, b) => b.name.length - a.name.length,
  );
  if (command === undefined) return true;
  const typed = argv.slice(command.name.split(' ').length);
  if (typed.length === 0 || command.spec === undefined) return false;
  const namespace = typed[typed.indexOf('-n') + 1];
  if (typed.includes('-n') && namespace?.includes('/')) return true;
  try {
    const args = parseArgv(command.spec, typed);
    return Boolean(args && command.check?.(args));
  } catch (err) {
    if (err instanceof CommandRefused) return true;
    throw err;
  }
}

/** The lines of `files` their command does not take: a line each, `<file>: <line>`. */
const refusedLinesIn = (files: Map<string, string>) =>
  [...files].flatMap(([file, text]) =>
    linesIn(text)
      .filter(isRefused)
      .map((line) => `${file}: ${line}`),
  );

/** Her files, but her generated verbs skill, whose lines are the command table's own usages. */
const written = () => new Map([...shipped()].filter(([file]) => !file.startsWith('skills/verbs/')));

test('each nemia line her files and the builtin skills give is one its command takes', () => {
  const builtin = shipped(BUILTIN_SKILLS);
  assert.ok(linesIn(builtin.get('build-a-step/SKILL.md') ?? '').length > 5, 'the lines of a builtin skill are read');
  assert.ok(linesIn(written().get('skills/create-a-factory/SKILL.md') ?? '').length > 5, 'and those of a skill of hers');
  assert.deepEqual(refusedLinesIn(written()), []);
  assert.deepEqual(refusedLinesIn(builtin), []);
  const declines = [...shipped(BUILTIN_WORKFLOWS)].filter(([file]) => /^skills\/(?:leave-out-the-declined|groom-the-inbox)\//.test(file));
  assert.equal(declines.length, 2, 'the skills of the shipped reviews that read what was declined');
  assert.deepEqual(refusedLinesIn(new Map(declines)), []);
});

test('REFUSED: a line with a word its command does not take, a namespace that is no factory, a retired option or an unknown verb is named', () => {
  const bad = [
    'nemia apply -f agent.yaml drafts/x.md',
    'nemia apply -f hire.yaml -n <factory>/<step>',
    'nemia copy agents/<name> --file <file> --as <name>',
    'nemia agents card <name> --from yours',
    'nemia library add skill <name> --factory <factory>',
    'nemia conjure <name>',
    'npx wf agents card <name>',
  ];
  const good = ['nemia apply -f <file> --dry-run', 'nemia apply', 'nemia approve <run> <step> --budget <step>=<amount>', 'nemia <verb> …'];
  const files = new Map([['skills/x/SKILL.md', [...bad, ...good].map((line) => `Type \`${line.replace(' -', '\n-')}\`.`).join('\n')]]);
  assert.deepEqual(
    refusedLinesIn(files),
    bad.map((line) => `skills/x/SKILL.md: ${line}`),
  );
});

/** The skills `files` read by name with `nemia get skills <name>` that are no builtin skill: a line each, `<file>: <name>`. */
const unshippedIn = (files: Map<string, string>) =>
  [...files].flatMap(([file, text]) =>
    [...text.replace(/\s+/g, ' ').matchAll(/nemia get skills[ /]([a-z][a-z-]*)/g)]
      .map((m) => m[1] ?? '')
      .filter((name) => !skillFolders(BUILTIN_SKILLS).includes(name))
      .map((name) => `${file}: ${name}`),
  );

test('each skill her files and the builtin skills read by name is a builtin one', () => {
  assert.ok(written().get('agents/nemia.md')?.includes('nemia get skills build-a-step'), 'her instruction leads to one');
  assert.deepEqual([...unshippedIn(written()), ...unshippedIn(shipped(BUILTIN_SKILLS))], []);
});

test('REFUSED: a skill read by a name no builtin skill has is named', () => {
  assert.deepEqual(unshippedIn(new Map([['skills/x/SKILL.md', 'Read `nemia get skills\nno-such-skill -o yaml`.']])), [
    'skills/x/SKILL.md: no-such-skill',
  ]);
});

/** Where `files` name an agent of the team: a line each, as `oursIn` says them. */
const teamIn = (files: Map<string, string>) => oursIn(files).filter((line) => TEAM.some((name) => line.endsWith(`: ${name}`)));

test("no builtin skill names an agent of this repository's team", () => {
  assert.deepEqual(teamIn(shipped(BUILTIN_SKILLS)), []);
});

test('REFUSED: a builtin skill that names an agent of the team is named, and one that names a file any repository has is not', () => {
  const files = new Map([['x/SKILL.md', `As ${TEAM[0]} does, read CLAUDE.md.`]]);
  assert.deepEqual(teamIn(files), [`x/SKILL.md: ${TEAM[0]}`]);
});

/** The ways to the api but a verb a call of hers could take: a shell's HTTP clients and the harness's own fetch. */
const AROUND_VERBS = ['curl', 'wget', 'WebFetch'];

/** Where `files` hand her a way to the api but a verb (`AROUND_VERBS`), whole: a line each, `<file>: <word>`. */
const aroundVerbsIn = (files: Map<string, string>) =>
  [...files].flatMap(([file, text]) =>
    AROUND_VERBS.filter((word) => new RegExp(`(?<![\\w-])${word}(?![\\w-])`).test(text)).map((word) => `${file}: ${word}`),
  );

test('what ships with Nemia hands her no way to the api but a verb: no curl, wget or WebFetch', () => {
  assert.deepEqual(aroundVerbsIn(shipped()), []);
});

test('REFUSED: a skill of hers that reads the quota with curl is named', () => {
  const files = new Map([
    ['skills/x/SKILL.md', 'Read the pace with `curl -s http://127.0.0.1:8787/api/quota`.'],
    ['skills/y/SKILL.md', 'Read the pace with `nemia quota`.'],
  ]);
  assert.deepEqual(aroundVerbsIn(files), ['skills/x/SKILL.md: curl']);
});

test('each skill her instruction and her skills name ships under nemia/skills/, with its folder as its name', () => {
  const files = shipped();
  const named = skillsNamed(files);
  assert.ok(named.length >= 3, `her instruction names her skills: ${named.join(', ')}`);
  const missing = named.filter((line) => !files.has(`skills/${line.split(': ')[1]}/SKILL.md`));
  assert.deepEqual(missing, []);
  for (const [file, text] of files) {
    const at = /^skills\/([^/]+)\/SKILL\.md$/.exec(file);
    if (at) assert.match(text, new RegExp(`^---\\nname: ${at[1]}\\n`), file);
  }
  assert.deepEqual(skillsNamed(new Map([['agents/nemia.md', 'use the `grant-access` skill']])), ['agents/nemia.md: grant-access']);
});

/** The phrases that name a step's gate: its key, its flag, a step at its gate, any step's gate, a step gated at one. */
const STEP_GATE = /`gate:`|--gate\b|\bits gate\b|\bstep's gate\b|\bgated at\b/gi;

/**
 * Where `files` say "gate" of anything but a step's gate (`STEP_GATE`), across line breaks: a line each, `<file>: <the words before it and
 * the word>`.
 */
const gateWordsIn = (files: Map<string, string>) =>
  [...files].flatMap(([file, text]) => {
    const flat = text.replace(/\s+/g, ' ').replace(STEP_GATE, (said) => said.replace(/gat/gi, '—'));
    return [...flat.matchAll(/(?:\S+ ){0,3}\S*\bgat(?:e|es|ed|ing)\b/gi)].map((m) => `${file}: ${m[0]}`);
  });

test('what ships with Nemia, and this factory\'s instruction to her, say "gate" only for a step\'s gate, but in her generated verbs skill', () => {
  const files = shipped();
  files.delete('skills/verbs/SKILL.md');
  files.delete('skills/verbs/tools.md');
  assert.ok(files.has('agents/nemia.md') && files.has('skills/bring-what-waits/SKILL.md'), 'her instruction and her skills are read');
  files.set('NEMIA.md', fs.readFileSync(path.join(REPO, 'NEMIA.md'), 'utf8'));
  assert.deepEqual(gateWordsIn(files), []);
});

test('REFUSED: "gate" said of what is not a step\'s gate is named, across a line break; a step\'s gate is not', () => {
  const files = new Map([
    ['NEMIA.md', "His check files cards. Bring each card to the person as a gate. The landing step's gate is the person's."],
    ['skills/recap/SKILL.md', 'Offer to bring a waiting\ngate, rather than unasked.'],
    [
      'skills/bring-what-waits/SKILL.md',
      "A step at its\ngate: a step's gate, the design step's\ngate, its `gate:`, --gate <step>, a run gated at plan.",
    ],
  ]);
  assert.deepEqual(gateWordsIn(files), ['NEMIA.md: person as a gate', 'skills/recap/SKILL.md: bring a waiting gate']);
});

test('each of her skills reads as Claude Code reads her plugin, and the skill bring-what-waits replaced is gone', () => {
  const dir = path.join(SHIPPED, 'skills');
  const names = skillFolders(dir);
  assert.ok(names.includes('bring-what-waits') && names.includes('verbs'), `her skills are read: ${names.join(', ')}`);
  assert.deepEqual(
    names.map((name) => [name, skillRead(name, path.join(dir, name)).error]).filter(([, error]) => error !== null),
    [],
  );
  assert.ok(!fs.existsSync(path.join(dir, 'bring-a-gate')), 'bring-a-gate is gone');
  const plugin = JSON.parse(fs.readFileSync(path.join(SHIPPED, '.claude-plugin', 'plugin.json'), 'utf8')) as { name?: unknown };
  assert.equal(plugin.name, 'nemia');
});

/** The section of `bring-what-waits` that brings a step in each reason a try of it waits on the person for (`WAITS_ON_PERSON`). */
const BROUGHT_IN: Record<string, string> = {
  AwaitingApproval: 'A step at its gate',
  AwaitingAnswer: "A step's question to the person",
  AwaitingRound: 'A loop out of rounds',
  OverBudget: 'A step at its cap',
  BudgetExhausted: 'A step at its cap',
};

test('each reason a try waits on the person for has a section of bring-what-waits that brings it', () => {
  const waiting = Object.entries(WAITS_ON_PERSON)
    .filter(([, waits]) => waits)
    .map(([reason]) => reason);
  assert.deepEqual([...waiting].sort(), Object.keys(BROUGHT_IN).sort(), 'a reason that waits on the person is given its section here');
  const skill = fs.readFileSync(path.join(SHIPPED, 'skills', 'bring-what-waits', 'SKILL.md'), 'utf8');
  assert.deepEqual(
    waiting.filter((reason) => !skill.includes(`\n## ${BROUGHT_IN[reason]}\n`)),
    [],
  );
});

/** The sections each of these files keeps, by its path under `nemia/`, each a `## <heading>` line of its own. */
const SECTIONS: Record<string, string[]> = {
  'skills/recruit-or-create/SKILL.md': ['When', 'Search', 'Read each against the need', 'Propose', 'Recruit', 'Create'],
  'skills/first-meeting/SKILL.md': ['When', 'Introduce yourself', 'The offer', 'Never unasked'],
  'agents/nemia.md': ['Who decides', 'Whose decision it was', 'What you learn of the person'],
  'skills/bring-what-waits/SKILL.md': ["A factory's upgrade", "A factory's takeover"],
  'skills/create-a-factory/SKILL.md': ['1. Ask what it is for', '2. Propose a template, where one fits', '9. Stop, and say what stands'],
  'skills/write-a-card/SKILL.md': ["Read the factory's rules first", 'Its labels'],
  'skills/recap-a-factory/SKILL.md': ['When', 'Read it', 'What it says', 'What to propose', 'Offer the review', 'Start it', 'Bring it'],
};

/** The sections of `SECTIONS` that `files` miss, a file not there missing them all: a line each, `<file>: <heading>`. */
const missingSections = (files: Map<string, string>) =>
  Object.entries(SECTIONS).flatMap(([file, headings]) =>
    headings.filter((heading) => !(files.get(file) ?? '').includes(`\n## ${heading}\n`)).map((heading) => `${file}: ${heading}`),
  );

test('her skills recruit-or-create, first-meeting, bring-what-waits, create-a-factory, write-a-card and recap-a-factory, and her instruction, keep their sections', () => {
  assert.deepEqual(missingSections(shipped()), []);
});

test('REFUSED: a first-meeting with a section dropped and another renamed is named for both', () => {
  const files = new Map([
    [
      'skills/first-meeting/SKILL.md',
      '---\nname: first-meeting\n---\n# First meeting\n\n## When\n\n## Introduce yourself\n\n## Never asked\n',
    ],
  ]);
  assert.deepEqual(
    missingSections(files).filter((line) => line.startsWith('skills/first-meeting/')),
    ['skills/first-meeting/SKILL.md: The offer', 'skills/first-meeting/SKILL.md: Never unasked'],
  );
});

/** The templates Nemia ships: each folder of the templates workspace that holds a `nemia.yaml`. */
const TEMPLATES = fs
  .readdirSync(path.join(REPO, 'packages', 'templates'), { withFileTypes: true })
  .filter((e) => e.isDirectory() && fs.existsSync(path.join(REPO, 'packages', 'templates', e.name, 'nemia.yaml')))
  .map((e) => e.name);

/** Where `files`' create-a-factory names a template Nemia ships, whole and in any case: a line each, `<file>: <template>`. */
const templatesNamed = (files: Map<string, string>) =>
  [...files]
    .filter(([file]) => file === 'skills/create-a-factory/SKILL.md')
    .flatMap(([file, text]) =>
      TEMPLATES.filter((name) => new RegExp(`(?<![\\w$-])${name}(?![\\w$-])`, 'i').test(text)).map((name) => `${file}: ${name}`),
    );

test('create-a-factory names no template Nemia ships: she reads the list, so another template needs no rewrite', () => {
  assert.ok(TEMPLATES.length > 0, 'the templates are read');
  assert.deepEqual(templatesNamed(shipped()), []);
});

test('REFUSED: a create-a-factory that proposes a shipped template by its name is named', () => {
  const files = new Map([['skills/create-a-factory/SKILL.md', `For software, propose \`${TEMPLATES[0]}\`.`]]);
  assert.deepEqual(templatesNamed(files), [`skills/create-a-factory/SKILL.md: ${TEMPLATES[0]}`]);
});

/** The facts of her memory each of these files names, by its path under `nemia/`, each said in backticks. */
const FACTS: Record<string, string[]> = {
  'agents/nemia.md': ['met', 'language', 'time-zone', 'cost-line'],
  'skills/first-meeting/SKILL.md': ['met'],
  'skills/write-a-card/SKILL.md': ['cost-line'],
  'skills/recap/SKILL.md': ['feed-cursor'],
};

/** The phrases that name a fact of her memory, across line breaks: "fact named `x`", "the fact `x`", "`x` fact", "kept as `x`". */
const FACT_SAID = /(?:\bfact(?:\s+named)?|\bkept\s+as|\bkeep\s+it\s+as)\s+`([a-z][a-z-]*)`|`([a-z][a-z-]*)`\s+fact\b/g;

/**
 * Where `files` name the facts of her memory otherwise than `FACTS`: a fact a file of `FACTS` does not say in backticks, and a fact said
 * by a phrase of `FACT_SAID` that `FACTS` does not hold: a line each, `<file>: <fact>`.
 */
const unnamedFacts = (files: Map<string, string>) => {
  const known = new Set(Object.values(FACTS).flat());
  const unsaid = Object.entries(FACTS).flatMap(([file, facts]) =>
    facts.filter((fact) => !(files.get(file) ?? '').includes(`\`${fact}\``)).map((fact) => `${file}: ${fact}`),
  );
  const unknown = [...files].flatMap(([file, text]) =>
    [...text.matchAll(FACT_SAID)]
      .map((m) => m[1] ?? m[2])
      .filter((fact) => !known.has(fact))
      .map((fact) => `${file}: ${fact}`),
  );
  return [...unsaid, ...unknown];
};

test('the facts of her memory are named alike in her instruction and in each skill that writes or reads them', () => {
  const files = shipped();
  assert.ok(unnamedFacts(new Map()).length > 0, 'a file of FACTS not there says none of its facts');
  assert.deepEqual(unnamedFacts(files), []);
});

test('REFUSED: a fact named otherwise, or said by another name across a line break, is named', () => {
  const files = new Map([
    ['skills/first-meeting/SKILL.md', 'With no fact named `met`, meet them. Then write the fact `met-person`: the date.'],
    ['skills/x/SKILL.md', 'Ask their zone once, and keep it as\n`timezone`; the `budget` fact too.'],
  ]);
  assert.deepEqual(
    unnamedFacts(files).filter((line) => /^skills\/(first-meeting|x)\//.test(line)),
    ['skills/first-meeting/SKILL.md: met-person', 'skills/x/SKILL.md: timezone', 'skills/x/SKILL.md: budget'],
  );
  assert.deepEqual(
    unnamedFacts(new Map([['skills/first-meeting/SKILL.md', 'Then write the fact `met-person`.']])).filter((line) =>
      line.startsWith('skills/first-meeting/'),
    ),
    ['skills/first-meeting/SKILL.md: met', 'skills/first-meeting/SKILL.md: met-person'],
  );
});

/** A step's denied call as the feed writes one: the one-shot her `reason=ToolDenied` selector takes, and whose words wake her. */
const DENIAL = upgraded({
  at: '2026-10-05T16:00:00.000Z',
  run: 'r-1',
  step: 'build',
  word: `${DENIED}Bash(git push)`,
  note: 'try 2',
  involved: { kind: 'Step', name: 'r-1/build' },
  labels: { run: 'r-1', step: 'build' },
  call: 'Bash(git push)',
  try: 2,
});

/** The lines of `files` that answer a step with words or choices and do not say whose decision it was: a line each, `<file>: <line>`. */
const unsaidIn = (files: Map<string, string>) =>
  [...files].flatMap(([file, text]) =>
    linesIn(text)
      .filter((line) => /^nemia (?:approve|retry) .*--(?:message|answer)\b/.test(line) && !/--(?:own|word-of)\b/.test(line))
      .map((line) => `${file}: ${line}`),
  );

test('each line her files give that answers a step says whose decision it was', () => {
  assert.deepEqual(unsaidIn(written()), []);
});

test('REFUSED: a line that answers a step and does not say whose decision it was is named; a round, which answers nothing, is not', () => {
  const files = new Map([
    [
      'skills/x/SKILL.md',
      '`nemia approve <run> <step> --message "go"`, `nemia retry <run> <step> --round`, `nemia retry <run> <step> --answer 1=a --own`',
    ],
  ]);
  assert.deepEqual(unsaidIn(files), ['skills/x/SKILL.md: nemia approve <run> <step> --message "go"']);
});

/** An answer at a gate as the feed writes one, and whose decision it was where who answered said. */
const answered = (decided?: { how: 'own' } | { how: 'relayed'; of: string }) =>
  upgraded({
    at: '2026-12-05T16:00:00.000Z',
    run: 'r-1',
    step: 'plan',
    word: 'approved',
    note: 'try 1',
    reason: 'Approved',
    involved: { kind: 'Step', name: 'r-1/plan' },
    labels: { run: 'r-1', step: 'plan' },
    ...(decided ? { decided } : {}),
  });

test('her recap reads the feed by two selectors: one takes the decisions of who answered, one the answers that did not say', () => {
  const lines = [answered({ how: 'own' }), answered({ how: 'relayed', of: 'ann' }), answered(), DENIAL];
  const taken = linesIn(shipped().get('skills/recap/SKILL.md') ?? '').flatMap((line) => {
    const selector = / -l (?:'([^']+)'|(\S+))/.exec(line);
    return selector ? [lines.map((l) => selects(parseSelectors([selector[1] ?? selector[2] ?? '']), l))] : [];
  });
  assert.deepEqual(taken, [
    [true, false, false, false],
    [false, false, true, false],
  ]);
});

/** Each of `said` that `text` does not name in backticks: a line each. */
const unnamedWords = (text: string, said: readonly string[]) => said.filter((word) => !text.includes(`\`${word}\``));

test('her instruction names both the word a denial shows her and the reason her selector asks for', () => {
  assert.equal(
    feedLineWords(DENIAL),
    `16:00:00  r-1  build  ${DENIED}Bash(git push)  · try 2`,
    'the message that wakes her carries the word and the call, and no reason field',
  );
  assert.equal(DENIAL.reason, 'ToolDenied', 'the reason is hers to select on, not hers to read');
  assert.deepEqual(unnamedWords(shipped().get('agents/nemia.md') ?? '', [DENIED.trim(), 'ToolDenied']), []);
});

test('REFUSED: an instruction that names the reason alone, and not the word the message shows, is named for it', () => {
  const only = 'When a line’s reason is `ToolDenied`, read it with the `grant-access` skill.';
  assert.deepEqual(unnamedWords(only, [DENIED.trim(), 'ToolDenied']), [DENIED.trim()]);
  assert.deepEqual(unnamedWords(`${only} A line says \`denied:\` and the call.`, [DENIED.trim(), 'ToolDenied']), []);
});

test("her plugin's agent is the file the keeper reads, and the only agent it ships", () => {
  assert.equal(SHIPPED_NEMIA, SHIPPED, 'the keeper reads the shipped plugin');
  assert.equal(nemiaDefinition(), path.join(SHIPPED, 'agents', 'nemia.md'));
  assert.deepEqual(
    [...shipped().keys()].filter((file) => file.startsWith('agents/') || (file.endsWith('.md') && !file.startsWith('skills/'))),
    ['agents/nemia.md'],
  );
});

test('her folder ships no MCP server: a session outside the store connects to its port by the line `nemia pair` prints', () => {
  assert.equal(shipped().has('.mcp.json'), false, 'no .mcp.json ships with her');
});
