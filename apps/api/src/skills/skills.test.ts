/**
 * The board's skill picker (skills.ts): the skills an agent of yours can be given, by place, in the order a start finds a name, and what
 * is built into Nemia beside them — the package's own, found by name by an agent of yours and so listed under no other place; where a
 * row's `found` is read, the tests' team (`team.ts`) is handed to `listSkills` as the builtin place — in a scratch store and a scratch
 * repository. Every refusal is made to refuse, asserted on its words,
 * with the library as it was. And one skill on its own page, and one of yours
 * written on the board: made, changed at its version, its preload switched — each moving the version of every agent that gives it.
 *
 * The repository's `.claude/skills` is written first and your library after, so neither the order on disk nor the order of the names puts
 * your library first: only the lookup does.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { engine, SKILLS_LIST, skillCopyCommand } from 'agent-orchestrator';
import { skillTurnCost, type SkillDraft } from 'agent-orchestrator/workflow';
import { scratch } from 'test-kit/scratch';
import { Effect, Layer } from 'effect';
import { AgentDoor, SkillDoor, type AgentDoorShape, type SkillDoorShape } from 'agent-orchestrator';
import { addFactory, agentDoorMemory, skillDoorMemory } from 'agent-orchestrator/testing';
import { app as served, appOf, liveOf } from '../app.ts';
import { foundInOf, listSkills, BUILTIN_SKILLS, BUILTIN_WORKFLOW_SKILLS, sourceOf, yourSkillsRead } from './skills.ts';
import { StoreRoot } from '../store.ts';
import { TEAM } from '../../test/team.ts';
import { asAgentListing } from '../../test/definitions.ts';
import { type Status, TABLE_ACCEPT, tableLines, type SkillList, type Table } from 'objects';
import { runWith } from '../../test/builtin-place.ts';
/** The scratch repository, read in `default` by its `?repo=` (`ON_REPO`), which the factory `bench`, filed on it, lets the api read. */
const repo = scratch('nemia-api-skills-repo-');
execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
addFactory({ name: 'bench', volumes: [repo].map((r) => `${r}:rw`) });
const ON_REPO = `repo=${encodeURIComponent(repo)}`;

/** `url` with the scratch repository's `?repo=`, where it asks the default factory and names no repository. */
const onRepoUrl = (url: string) =>
  !/^\/api\/namespaces\/default(?:[/?]|$)/.test(url) || /[?&]repo=/.test(url) ? url : `${url}${url.includes('?') ? '&' : '?'}${ON_REPO}`;

/** `on`, each request it is asked read on the scratch repository (`onRepoUrl`). */
const onRepo = (on: typeof served) => ({
  request: (url: string, init?: RequestInit) => on.request(onRepoUrl(url), init),
});
const app = onRepo(served);

/** Each skill folder of `dirs` read through the table's `skills`, at the harness's root, as a request reads them. */
const readSkills = (dirs: readonly string[]) => runWith(engine(process.env), SKILLS_LIST.handler({ skills: dirs }));

type SkillPlace = import('./skills.ts').SkillPlace;
type SkillRow = import('./skills.ts').SkillRow;

/** Nemia's builtin skills: the orchestrator package's `skills/`. Read, never written. */
const BUILTIN = BUILTIN_SKILLS;
/** The skills in `folder`, by name: each folder of it that holds a SKILL.md. */
const skillsIn = (folder: string) =>
  fs.existsSync(folder) ? fs.readdirSync(folder).filter((name) => fs.existsSync(path.join(folder, name, 'SKILL.md'))) : [];
/** Every skill Nemia builds in, sorted: its own, then those of its builtin workflows. */
const builtin = [...new Set([...skillsIn(BUILTIN), ...skillsIn(BUILTIN_WORKFLOW_SKILLS)])].sort();
/** The tests' team's skills, standing in for a builtin place where a row's `found` is read. */
const TEAM_SKILLS = path.join(TEAM, 'skills');
/** A team skill your library has, one the repository has, and one neither has. */
const [inLibrary, inRepo, toCopy] = ['ask-for-another-round', 'implement-a-change', 'review-a-change'];
const LIBRARY = path.join(root, 'workflows', 'skills');
const THEIRS = path.join(repo, '.claude', 'skills');

function skill(dir: string, name: string, text: string) {
  fs.mkdirSync(path.join(dir, name), { recursive: true });
  fs.writeFileSync(path.join(dir, name, 'SKILL.md'), text);
}

skill(THEIRS, 'shared', "---\ndescription: The repository's.\n---\nTheirs.\n");
skill(THEIRS, 'review', '---\nname: code-review\ndescription: Reviews a change.\n---\nReview it.\n');
skill(THEIRS, 'scratch', '# Scratch\n\nNo frontmatter.\n');
skill(THEIRS, inRepo, "---\ndescription: The repository's own of a team's name.\n---\nTheirs.\n");
skill(path.join(repo, 'workflows', 'skills'), 'beside', "---\ndescription: Beside the repository's agents.\n---\nNot for yours.\n");
skill(LIBRARY, 'shared', '---\ndescription: Mine.\n---\nMine.\n');
skill(LIBRARY, 'mine', '---\ndescription: "Writes a decision."\ntags: ["decision"]\n---\n# Mine\n\nWrite it down.\n');
skill(LIBRARY, 'always', '---\ndescription: Asks when it reads two ways.\npreload: true\n---\nAsk before you guess, every time.\n');
fs.cpSync(path.join(TEAM_SKILLS, inLibrary), path.join(LIBRARY, inLibrary), { recursive: true });
fs.mkdirSync(path.join(root, 'workflows', 'agents'), { recursive: true });
fs.writeFileSync(
  path.join(root, 'workflows', 'agents', 'scribe.md'),
  '---\ndescription: Writes notes.\nskills: mine, shared, review\ntools: Read, Skill\n---\nWrite.\n',
);
fs.writeFileSync(path.join(root, 'workflows', 'agents', 'clerk.md'), '---\ndescription: Files notes.\nskills: mine\n---\nFile.\n');
fs.writeFileSync(path.join(root, 'workflows', 'agents', 'broken.md'), '---\nskills: shared\ncheck: npm test\n---\nNope.\n');

const json = { 'content-type': 'application/json' };
type SkillObject = {
  metadata: { name: string; resourceVersion: string };
  spec: Record<string, unknown> & { body: string };
  status: Record<string, unknown> & { origin: string; dir: string; usedBy: Array<{ from: string; name: string }> };
};

/** A Skill as the row the retired `GET /api/skills` listed it as: its users of yours by name. */
const rowOfObject = ({ metadata: { name }, status: o }: SkillObject) =>
  ({
    name,
    from: o.origin,
    dir: o.dir,
    entry: o.entry,
    error: o.error,
    preload: o.preload,
    cost: o.cost,
    usedBy: o.usedBy.filter((u) => u.from === 'user').map((u) => u.name),
    found: o.found,
  }) as SkillRow;

/** A Skill as the page the retired `GET /api/skills/<from>/<name>` answered: its row, version, draft, body, users and copy. */
const detailOfObject = (o: SkillObject) => {
  const { body, ...lines } = o.spec;
  const draft = Object.keys(lines).length || o.status.error === null ? { name: o.metadata.name, ...lines, body } : null;
  return { skill: rowOfObject(o), version: o.metadata.resourceVersion, draft, body, users: o.status.usedBy, copyHint: o.status.copyHint };
};

/**
 * A write this story wrote for the routes the Skill object replaced, sent to the object's path in `default` (skills/handlers.ts): a
 * `copy` of a builtin as its `/copy`, a `skill` as the spec named in `metadata`, a `preload` alone as itself, a `version` as
 * `metadata.resourceVersion`. A Skill answered is read as the page the story asserts on; a refusal as it is.
 */
async function sentTo(method: 'POST' | 'PUT', url: string, body: unknown, headers: Record<string, string>) {
  const [, name] = /^\/api\/skills\/[^/]+(?:\/([^/]+))?$/.exec(url) ?? [];
  const D = '/api/skills';
  const asked = (typeof body === 'object' && body !== null && !Array.isArray(body) ? body : null) as Record<string, unknown> | null;
  let at = method === 'PUT' ? `${D}/${name}` : D;
  let verb: 'POST' | 'PUT' = method;
  let sent: string | undefined = typeof body === 'string' ? body : JSON.stringify(body);
  if (asked) {
    const { copy, skill, version, preload, ...rest } = asked;
    if (method === 'POST' && typeof copy === 'string' && skill === undefined)
      [at, sent] = [`${D}/${encodeURIComponent(copy)}/copy`, undefined];
    else {
      const { name: named, ...spec } = (typeof skill === 'object' && skill !== null ? skill : {}) as Record<string, unknown>;
      const metadata = { ...(named !== undefined && { name: named }), ...(version !== undefined && { resourceVersion: version }) };
      sent = JSON.stringify({ ...rest, metadata, ...(skill !== undefined && { spec }), ...(preload !== undefined && { preload }) });
      if (method === 'POST') [at, verb] = [`${D}/${encodeURIComponent(typeof named === 'string' ? named : 'unnamed')}`, 'PUT'];
    }
  }
  if (method === 'POST' && at === D) [at, verb] = [`${D}/unnamed`, 'PUT'];
  const res = await app.request(at, { method: verb, headers, ...(sent !== undefined && { body: sent }) });
  if (!res.ok) return res;
  return new Response(JSON.stringify(detailOfObject((await res.json()) as SkillObject)), { status: res.status, headers: json });
}
const send = (url: string, body: unknown, headers: Record<string, string> = json) => sentTo('POST', url, body, headers);

/** Every file of the library, by its path in it, with what it holds. */
const snapshot = () =>
  Object.fromEntries(
    (fs.readdirSync(LIBRARY, { recursive: true }) as string[])
      .sort()
      .filter((f) => fs.statSync(path.join(LIBRARY, f)).isFile())
      .map((f) => [f, fs.readFileSync(path.join(LIBRARY, f), 'utf8')]),
  );

async function refused(res: Response | Promise<Response>, status: number, reason: Status['reason']) {
  const before = snapshot();
  const answer = await res;
  const body = (await answer.json()) as Status;
  assert.equal(answer.status, status, body.message);
  assert.equal(body.reason, reason);
  assert.deepEqual(snapshot(), before, 'a refused copy leaves the library as it was');
  assert.deepEqual(
    fs.readdirSync(LIBRARY).filter((n) => n.startsWith('.')),
    [],
    'with no half-copied folder in it',
  );
}

/** The skills by place, as the retired `GET /api/skills` listed them: yours, the repository's, the builtin. */
async function listed(on: { request: typeof app.request } = app) {
  const places: SkillPlace[] = [];
  for (const from of ['user', 'repo', 'builtin'] as const) {
    const res = await on.request(`/api/namespaces/default/skills?origin=${from}`);
    assert.equal(res.status, 200);
    const items = ((await res.json()) as { items: SkillObject[] }).items;
    places.push({ from, dir: items[0] ? path.dirname(items[0].status.dir) : '', skills: items.map(rowOfObject) });
  }
  return places;
}

const rowOf = (places: SkillPlace[], from: string, name: string) =>
  places.find((p) => p.from === from)?.skills.find((s) => s.name === name);

test("the skills are listed by place — yours, the repository's, then what is built into Nemia — each name where an agent of yours finds it", async () => {
  const places = await listed();
  assert.deepEqual(
    places.map((p) => [p.from, p.dir]),
    [
      ['user', LIBRARY],
      ['repo', THEIRS],
      ['builtin', BUILTIN],
    ],
  );
  assert.deepEqual(
    places[0].skills.map((s) => s.name),
    ['always', inLibrary, 'mine', 'shared'].sort(),
  );
  assert.deepEqual(
    places[1].skills.map((s) => s.name),
    [inRepo, 'review', 'scratch', 'shared'].sort(),
    "the name in both is the repository's too, read at its origin: yours shadows it",
  );
  assert.deepEqual(
    places[2].skills.map((s) => s.name),
    builtin,
    "Nemia's builtin skills, and not its git place's, which nobody copies",
  );
  assert.ok(builtin.length > 0, 'Nemia ships builtin skills');
  assert.equal(rowOf(places, 'user', 'shared')!.entry?.description, 'Mine.', 'your library wins a name the repository has too');
  assert.equal(rowOf(places, 'user', 'shared')!.dir, path.join(LIBRARY, 'shared'));
  assert.ok(
    !places.some((p) => p.skills.some((s) => s.name === 'beside')),
    "the repository's workflows/skills is no place an agent of yours looks",
  );
});

test('a builtin skill an agent of yours gives, which no place has, lists that agent beside it', async () => {
  const [name] = builtin;
  assert.ok(name !== undefined, 'Nemia ships a builtin skill');
  const asker = path.join(root, 'workflows', 'agents', 'asker.md');
  fs.writeFileSync(asker, `---\ndescription: Asks.\nskills: ${name}\n---\nAsk.\n`);
  try {
    const row = rowOf(await listed(), 'builtin', name)!;
    assert.deepEqual(row.usedBy, ['asker']);
    assert.equal(row.found, null, 'no place of yours has its name');
  } finally {
    fs.rmSync(asker);
  }
});

test('a skill is listed with its card entry, whether it is loaded every turn, what it costs a turn, and the agents of yours that give it', async () => {
  const places = await listed();
  const mine = rowOf(places, 'user', 'mine')!;
  assert.deepEqual(mine.entry, { id: 'mine', name: 'mine', description: 'Writes a decision.', tags: ['decision'] });
  assert.equal(mine.error, null);
  assert.equal(mine.preload, false);
  assert.deepEqual(mine.cost, skillTurnCost('mine', fs.readFileSync(path.join(LIBRARY, 'mine', 'SKILL.md'), 'utf8')));
  assert.equal(mine.cost.perTurn, mine.cost.listed, 'named, it costs its listing');
  assert.deepEqual(mine.usedBy, ['clerk', 'scribe'], 'the agents of yours that give it, and not one that does not read');
  const always = rowOf(places, 'user', 'always')!;
  assert.equal(always.preload, true);
  assert.equal(always.cost!.perTurn, always.cost!.listed + always.cost!.body, 'preloaded, its body too');
  assert.deepEqual(always.usedBy, []);
  assert.deepEqual(rowOf(places, 'repo', 'review')!.usedBy, ['scribe']);
  assert.equal(rowOf(places, 'repo', 'review')!.entry?.name, 'code-review');
});

test('a skill whose SKILL.md is no card entry is listed with the refusal, and a link is listed unread', async () => {
  const scratchRow = rowOf(await listed(), 'repo', 'scratch')!;
  assert.equal(scratchRow.entry, null);
  assert.ok(scratchRow.error, 'the refusal is listed with the row');
  const outside = scratch('nemia-api-skills-outside-');
  skill(outside, 'far', '---\ndescription: Far away.\n---\nSecret.\n');
  fs.symlinkSync(path.join(outside, 'far'), path.join(LIBRARY, 'far'));
  try {
    const far = rowOf(await listed(), 'user', 'far')!;
    assert.equal(far.entry, null);
    assert.equal(far.cost, null, 'nothing of what it points at is read');
    assert.match(far.error ?? '', /^far is a link/);
  } finally {
    fs.rmSync(path.join(LIBRARY, 'far'));
  }
});

test('a repository skill linked inside the repository lists under repo, read, with its page; one linked outside lists there unread', async () => {
  fs.mkdirSync(path.join(repo, 'kept'), { recursive: true });
  skill(path.join(repo, 'kept'), 'inside', '---\ndescription: Kept inside.\n---\nInside.\n');
  const outside = scratch('nemia-api-skills-outside-');
  skill(outside, 'apart', '---\ndescription: Kept apart.\n---\nSecret.\n');
  fs.symlinkSync('../../kept/inside', path.join(THEIRS, 'inside'));
  fs.symlinkSync(path.join(outside, 'apart'), path.join(THEIRS, 'apart'));
  try {
    const places = await listed();
    const inside = rowOf(places, 'repo', 'inside')!;
    assert.equal(inside.error, null);
    assert.equal(inside.entry?.description, 'Kept inside.');
    const page = await detail('repo', 'inside');
    assert.equal(page.skill.entry?.description, 'Kept inside.');
    assert.match(page.version, /^[1-9][0-9]*$/);

    assert.equal(rowOf(places, 'user', 'apart'), undefined, 'listed where its folder is');
    const apart = rowOf(places, 'repo', 'apart')!;
    assert.equal(apart.entry, null);
    assert.equal(apart.cost, null, 'nothing of what it points at is read');
    assert.ok(apart.error, 'the refusal is listed with the row');
    const res = await pageOf('repo', 'apart');
    assert.equal(res.status, 200, 'its page answers, and says the refusal');
    const refused = (await res.json()) as SkillDetail;
    assert.equal(refused.skill.entry, null);
    assert.equal(refused.skill.error, apart.error, 'and its page says the same refusal');
    assert.doesNotMatch(JSON.stringify(refused), /Secret/, 'and its page reads none of it either');
  } finally {
    fs.rmSync(path.join(THEIRS, 'inside'));
    fs.rmSync(path.join(THEIRS, 'apart'));
    fs.rmSync(path.join(repo, 'kept'), { recursive: true });
  }
});

test('a builtin skill says where an agent of yours already finds its name: in your library, in the repository, or nowhere yet', async () => {
  const yoursRead = await Effect.runPromise(Effect.provideService(yourSkillsRead(repo, root, [TEAM_SKILLS]), StoreRoot, root));
  const places = await listSkills(readSkills, repo, root, yoursRead);
  assert.equal(rowOf(places, 'builtin', inLibrary)!.found, 'user');
  assert.equal(rowOf(places, 'builtin', inRepo)!.found, 'repo');
  assert.equal(rowOf(places, 'builtin', toCopy)!.found, null);
  assert.equal(rowOf(places, 'builtin', toCopy)!.error, null, 'every skill of the place reads');
  assert.ok(
    places[2].skills.every((s) => s.usedBy.length === 0),
    'no agent of yours is given a skill from where it is built into Nemia',
  );
});

test("REFUSED at shipped defaults: a skill Nemia does not ship, a name that is not a skill's, and a body that is none", async () => {
  for (const name of ['no-such-skill', toCopy, '../agents', 'Bad_Name'])
    await refused(send('/api/skills/yours', { copy: name }), 404, 'NotFound');
  await refused(send('/api/skills/yours', { copy: 7 }), 400, 'BadRequest');
  await refused(send('/api/skills/yours', [toCopy]), 400, 'BadRequest');
  await refused(send('/api/skills/yours', '{'), 400, 'BadRequest');
});

test('an agent is listed with each skill it gives, where it is found and what it costs, and one no place has with why', async () => {
  fs.writeFileSync(path.join(root, 'workflows', 'agents', 'lost.md'), '---\ndescription: Lost.\nskills: always, gone\n---\nLook.\n');
  try {
    const res = await app.request('/api/namespaces/default/agents/scribe?origin=user');
    const scribe = asAgentListing((await res.json()) as never) as unknown as import('../agents/agents.ts').AgentListing;
    assert.deepEqual(
      scribe.given.map((g) => [g.name, g.from, g.entry?.description ?? g.error]),
      [
        ['mine', 'user', 'Writes a decision.'],
        ['shared', 'user', 'Mine.'],
        ['review', 'repo', 'Reviews a change.'],
      ],
    );
    const lost = asAgentListing(
      (await (await app.request('/api/namespaces/default/agents/lost?origin=user')).json()) as never,
    ) as unknown as import('../agents/agents.ts').AgentListing;
    assert.equal(lost.given[0].preload, true);
    assert.equal(lost.given[0].cost!.perTurn, lost.given[0].cost!.listed + lost.given[0].cost!.body);
    assert.deepEqual([lost.given[1].from, lost.given[1].cost], [null, null]);
    assert.match(lost.given[1].error ?? '', /^No skills folder has `gone` — looked in /);
  } finally {
    fs.rmSync(path.join(root, 'workflows', 'agents', 'lost.md'));
  }
});

/** A Skill as the page the retired `GET /api/skills/<from>/<name>` answered (`detailOfObject`): what the story asserts on. */
type SkillDetail = {
  skill: SkillRow;
  version: string;
  draft: SkillDraft | null;
  body: string;
  users: SkillObject['status']['usedBy'];
  copyHint: string | null;
};

/** A Skill written, as the page the retired writes answered. */
type SkillSaved = SkillDetail;

const put = (url: string, body: unknown, headers: Record<string, string> = json) => sentTo('PUT', url, body, headers);

/** A skill's page, read from the object at its origin. */
async function pageOf(from: string, name: string) {
  const res = await app.request(`/api/namespaces/default/skills/${name}?origin=${from}`);
  if (!res.ok) return res;
  return new Response(JSON.stringify(detailOfObject((await res.json()) as SkillObject)), { status: res.status, headers: json });
}

async function detail(from: string, name: string) {
  const res = await pageOf(from, name);
  const body = await res.json();
  assert.equal(res.status, 200, JSON.stringify(body));
  return body as SkillDetail;
}

const agentVersionOf = async (name: string) =>
  ((await (await app.request(`/api/namespaces/default/agents/${name}?origin=user`)).json()) as { metadata: { resourceVersion: string } })
    .metadata.resourceVersion;

const NOTES = {
  name: 'tidy-notes',
  title: 'Tidy notes',
  description: 'Rewrites notes one fact a line.',
  tags: ['notes'],
  examples: ['tidy my notes'],
  body: '# Tidy\n\nOne fact a line.',
};

test('a skill named with its folder is listed on its agent as written, found, with where the repository has it — and has a page, and no pick', async () => {
  const SITE = path.join(repo, 'apps', 'site', '.claude', 'skills');
  skill(SITE, 'lay-out', '---\ndescription: Lays a page out.\n---\nLay it out.\n');
  fs.writeFileSync(
    path.join(root, 'workflows', 'agents', 'typer.md'),
    '---\ndescription: Sets type.\nskills: review, apps/site:lay-out, apps/site:no-such\n---\nSet.\n',
  );
  try {
    const typer = asAgentListing(
      (await (await app.request('/api/namespaces/default/agents/typer?origin=user')).json()) as never,
    ) as unknown as import('../agents/agents.ts').AgentListing;
    assert.deepEqual(
      typer.given.map((g) => [g.name, g.from, g.foundIn, g.entry?.description ?? null]),
      [
        ['review', 'repo', '.claude/skills/review', 'Reviews a change.'],
        ['apps/site:lay-out', 'repo', 'apps/site/.claude/skills/lay-out', 'Lays a page out.'],
        ['apps/site:no-such', null, null, null],
      ],
    );
    assert.equal(typer.given[1].error, null);
    assert.ok(typer.given[2].error?.includes('holds no SKILL.md'), `one its folder has not keeps the refusal: ${typer.given[2].error}`);
    assert.deepEqual(
      (await listed()).flatMap((place) => place.skills.filter((row) => row.name.includes(':')).map((row) => row.name)),
      [],
      'the picker lists none of them',
    );
    const page = await pageOf('repo', 'apps%2Fsite:lay-out');
    assert.equal(page.status, 200, JSON.stringify(await page.clone().json()));
    for (const name of ['lay-out', 'site:lay-out', 'apps%2Fsite:no-such']) {
      const res = await pageOf('repo', name);
      assert.equal(res.status, 404, JSON.stringify(await res.json()));
    }
  } finally {
    fs.rmSync(path.join(root, 'workflows', 'agents', 'typer.md'));
    fs.rmSync(path.join(repo, 'apps'), { recursive: true });
  }
});

test("one of Nemia's builtin skills is Nemia's builtin, and no folder of the repository", () => {
  const skill = path.join(BUILTIN, 'grill-me');
  assert.equal(sourceOf(skill, repo, root), 'builtin');
  assert.equal(foundInOf(skill, repo, root), null);
});

test("a skill of Nemia's builtin workflows is Nemia's builtin too, and its page is served, so an agent of theirs names no skill that is not found", async () => {
  const skill = path.join(BUILTIN_WORKFLOW_SKILLS, 'read-the-stats');
  assert.equal(sourceOf(skill, repo, root), 'builtin');
  const res = await pageOf('builtin', 'read-the-stats');
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()));
});

test("REFUSED: where the repository has a skill is said for none of yours or Nemia's, nor the repository itself, nor a folder outside it", () => {
  assert.equal(foundInOf(path.join(repo, 'apps', 'site', '.claude', 'skills', 'lay-out'), repo, root), 'apps/site/.claude/skills/lay-out');
  assert.equal(foundInOf(path.join(THEIRS, 'review'), repo, root), '.claude/skills/review', "the repository's own place says its folder");
  assert.equal(
    foundInOf(path.join(repo, 'workflows', 'skills', 'beside'), repo, root),
    'workflows/skills/beside',
    'and the one beside its agents',
  );
  assert.equal(foundInOf(path.join(LIBRARY, 'mine'), repo, root), null, 'yours is no folder of the repository');
  assert.equal(foundInOf(path.join(BUILTIN, 'grill-me'), repo, root), null, "nor is Nemia's");
  assert.equal(foundInOf(repo, repo, root), null, 'the repository itself');
  assert.equal(
    foundInOf(`${repo}-twin/apps/site/.claude/skills/lay-out`, repo, root),
    null,
    "a sibling whose name starts with the repository's",
  );
  assert.equal(foundInOf(path.join(path.dirname(repo), 'lay-out'), repo, root), null, 'a folder outside it');
});

test("a skill's page names every agent that gives it where the repository's two places for skills are one folder", async () => {
  const team = path.join(repo, 'workflows', 'skills');
  skill(team, 'joined', '---\ndescription: One folder under both.\n---\nJoined.\n');
  fs.symlinkSync('../../workflows/skills/joined', path.join(THEIRS, 'joined'));
  fs.mkdirSync(path.join(repo, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(path.join(repo, 'workflows', 'agents', 'joiner.md'), '---\ndescription: Joins.\nskills: joined\n---\nJoin.\n');
  fs.writeFileSync(path.join(root, 'workflows', 'agents', 'mine-too.md'), '---\ndescription: Joins too.\nskills: joined\n---\nJoin.\n');
  try {
    assert.deepEqual((await detail('repo', 'joined')).users, [
      { from: 'repo', name: 'joiner' },
      { from: 'user', name: 'mine-too' },
    ]);
  } finally {
    fs.rmSync(path.join(root, 'workflows', 'agents', 'mine-too.md'));
    fs.rmSync(path.join(repo, 'workflows', 'agents'), { recursive: true });
    fs.rmSync(path.join(THEIRS, 'joined'));
    fs.rmSync(path.join(team, 'joined'), { recursive: true });
  }
});

test("a skill's page says what it says, what it costs a turn, the agents of either place that give this very folder, and how to move it", async () => {
  fs.mkdirSync(path.join(repo, 'workflows', 'agents'), { recursive: true });
  fs.writeFileSync(
    path.join(repo, 'workflows', 'agents', 'theirs.md'),
    "---\ndescription: The repository's.\nskills: mine, shared\n---\nWork.\n",
  );
  try {
    const mine = await detail('user', 'mine');
    assert.deepEqual(mine.draft, {
      name: 'mine',
      title: null,
      description: 'Writes a decision.',
      tags: ['decision'],
      examples: null,
      preload: false,
      body: '# Mine\n\nWrite it down.',
    });
    assert.match(mine.version, /^[1-9][0-9]*$/);
    assert.deepEqual(mine.users, [
      { from: 'repo', name: 'theirs' },
      { from: 'user', name: 'clerk' },
      { from: 'user', name: 'scribe' },
    ]);
    assert.deepEqual(mine.skill.cost, skillTurnCost('mine', fs.readFileSync(path.join(LIBRARY, 'mine', 'SKILL.md'), 'utf8')));
    assert.equal(mine.copyHint, `mkdir -p '${THEIRS}' && cp -r '${path.join(LIBRARY, 'mine')}' '${THEIRS}/'`);
    assert.deepEqual(
      (await detail('user', 'shared')).users,
      [{ from: 'user', name: 'scribe' }],
      '`shared` is in both places: an agent of yours finds yours',
    );
    const theirs = await detail('repo', 'shared');
    assert.deepEqual(theirs.users, [{ from: 'repo', name: 'theirs' }], "and the repository's agent finds its own first");
    assert.equal(theirs.copyHint, `mkdir -p '${LIBRARY}' && cp -r '${path.join(THEIRS, 'shared')}' '${LIBRARY}/'`);
    const broken = await detail('repo', 'scratch');
    assert.equal(broken.draft, null);
    assert.equal(broken.body, '# Scratch\n\nNo frontmatter.');
    assert.match(broken.skill.error ?? '', /has no frontmatter/);
    const builtinSkill = builtin.at(0);
    assert.ok(builtinSkill, 'Nemia builds a skill in');
    assert.equal((await detail('builtin', builtinSkill)).copyHint, null, 'a builtin skill is copied with the board, not by hand');
  } finally {
    fs.rmSync(path.join(repo, 'workflows', 'agents'), { recursive: true });
  }
  assert.equal((await pageOf('user', 'no-such')).status, 404);
  assert.equal((await pageOf('user', 'Bad_Name')).status, 404);
  assert.equal((await pageOf('elsewhere', 'mine')).status, 422, 'an origin that is none of the four');
});

test("a skill's page answers the text of its SKILL.md as written, null where it is not read, and no list carries it", async () => {
  const text = '---\n# Kept for the team.\ndescription: Says a thing.\nallowed-tools: Read\n---\n\nSay it.  \n\n';
  const outside = scratch('nemia-api-skills-outside-');
  skill(outside, 'linked', text);
  skill(THEIRS, 'as-written', text);
  fs.symlinkSync(path.join(outside, 'linked'), path.join(THEIRS, 'linked'));
  try {
    const objectOf = async (name: string) =>
      (await (await app.request(`/api/namespaces/default/skills/${name}?origin=repo`)).json()) as SkillObject;
    assert.equal((await objectOf('as-written')).status.source, text);
    assert.equal((await objectOf('linked')).status.source, null, 'a link out of the repository is not followed');
    const saved = await app.request('/api/skills/as-written', {
      method: 'PUT',
      headers: json,
      body: JSON.stringify({ metadata: { name: 'as-written' }, spec: { description: 'Says a thing.', body: 'Say it.' } }),
    });
    const made = (await saved.json()) as SkillObject;
    assert.equal(made.status.source, fs.readFileSync(path.join(LIBRARY, 'as-written', 'SKILL.md'), 'utf8'), 'a save answers what it wrote');
    const dry = await app.request('/api/skills/as-written?dryRun=All', {
      method: 'PUT',
      headers: json,
      body: JSON.stringify({
        metadata: { resourceVersion: made.metadata.resourceVersion },
        spec: { description: 'Says a thing.', body: 'Say another.' },
      }),
    });
    assert.match(String(((await dry.json()) as SkillObject).status.source), /Say another\./, 'a dry run answers what it would write');
    const list = (await (await app.request('/api/namespaces/default/skills')).json()) as { items: SkillObject[] };
    assert.deepEqual(
      list.items.filter((one) => 'source' in one.status),
      [],
    );
  } finally {
    for (const dir of [path.join(THEIRS, 'as-written'), path.join(THEIRS, 'linked'), path.join(LIBRARY, 'as-written')])
      fs.rmSync(dir, { recursive: true, force: true });
  }
});

test("each skill says where it is held: the repository's, yours and Nemia's", async () => {
  const items = async (from: string) =>
    ((await (await app.request(`/api/namespaces/default/skills?origin=${from}`)).json()) as { items: SkillObject[] }).items;
  const held = (skill: SkillObject) => skill.status.heldIn;
  const theirs = (await items('repo')).find((skill) => skill.metadata.name === inRepo);
  assert.equal(held(theirs!), 'repository', 'a repository skill says it is held by a repository');
  assert.equal(typeof theirs!.status.volume, 'string', 'and says which volume holds it');
  const yours = (await items('user'))[0];
  assert.equal(held(yours), 'library', 'a skill of your library says so');
  const nemias = (await items('builtin'))[0];
  assert.equal(held(nemias), 'builtin', "and so does one of Nemia's own");
});

test("a builtin skill's page is its object at ?origin=builtin, and an origin none of the four is refused", async () => {
  assert.equal((await pageOf('builtin', 'no-such')).status, 404, '`builtin` is an origin a page is read from');
  assert.equal((await pageOf('builtin', 'git')).status, 404, 'Nemia keeps no git skill: it has no page');
  assert.equal((await pageOf('nope', 'mine')).status, 422, 'an origin that is none of the four is refused');
});

test('a skill written on the board is made in your library, read back as its page reads it, and listed', async () => {
  const res = await send('/api/skills/yours', { skill: NOTES });
  const made = (await res.json()) as SkillSaved;
  assert.equal(res.status, 200, JSON.stringify(made));
  assert.deepEqual(fs.readdirSync(path.join(LIBRARY, 'tidy-notes')), ['SKILL.md']);
  assert.deepEqual(made.draft, { ...NOTES, preload: false });
  assert.equal(made.skill.dir, path.join(LIBRARY, 'tidy-notes'));
  assert.deepEqual(made.skill.entry, {
    id: 'tidy-notes',
    name: 'Tidy notes',
    description: NOTES.description,
    tags: ['notes'],
    examples: ['tidy my notes'],
  });
  assert.equal(
    fs.readFileSync(path.join(LIBRARY, 'tidy-notes', 'SKILL.md'), 'utf8'),
    '---\nname: tidy-notes\ntitle: Tidy notes\ndescription: Rewrites notes one fact a line.\ntags: [ notes ]\nexamples: [ tidy my notes ]\n---\n# Tidy\n\nOne fact a line.\n',
  );
  assert.ok(rowOf(await listed(), 'user', 'tidy-notes'));
});

test("a Skill's other text files: served in its spec where its folder holds any, and a write that gives them replaces them whole, a picture left", async () => {
  const D = '/api/skills';
  const files = [
    { path: 'notes/deep/how.md', text: 'One fact a line.\n' },
    { path: 'run.sh', text: 'echo ok\n' },
  ];
  const spec = { description: 'Keeps files beside it.', body: 'Read the notes.' };
  const made = await app.request(`${D}/filed`, {
    method: 'PUT',
    headers: json,
    body: JSON.stringify({ metadata: { name: 'filed' }, spec: { ...spec, files } }),
  });
  const object = (await made.json()) as SkillObject;
  assert.equal(made.status, 200, JSON.stringify(object));
  assert.deepEqual(object.spec.files, files);
  assert.equal(fs.readFileSync(path.join(LIBRARY, 'filed', 'notes', 'deep', 'how.md'), 'utf8'), files[0].text);
  const picture = new Uint8Array([0x89, 0x50, 0x4e, 0x47, 0, 1]);
  fs.writeFileSync(path.join(LIBRARY, 'filed', 'logo.png'), picture);
  const read = (await (await app.request(`${D}/filed?origin=user`)).json()) as SkillObject;
  assert.deepEqual(read.spec.files, files, 'the picture is not among them');
  const replaced = await app.request(`${D}/filed`, {
    method: 'PUT',
    headers: json,
    body: JSON.stringify({
      metadata: { resourceVersion: read.metadata.resourceVersion },
      spec: { ...spec, files: [{ path: 'run.sh', text: 'echo two\n' }] },
    }),
  });
  const now = (await replaced.json()) as SkillObject;
  assert.equal(replaced.status, 200, JSON.stringify(now));
  assert.deepEqual(now.spec.files, [{ path: 'run.sh', text: 'echo two\n' }]);
  assert.equal(fs.existsSync(path.join(LIBRARY, 'filed', 'notes', 'deep', 'how.md')), false);
  assert.deepEqual(new Uint8Array(fs.readFileSync(path.join(LIBRARY, 'filed', 'logo.png'))), picture);
  const none = (await (await app.request(`${D}/mine?origin=user`)).json()) as SkillObject;
  assert.equal('files' in none.spec, false, 'a skill whose folder holds no other text file serves no files');
  const out = await app.request(`${D}/filed`, {
    method: 'PUT',
    headers: json,
    body: JSON.stringify({
      metadata: { resourceVersion: now.metadata.resourceVersion },
      spec: { ...spec, files: [{ path: '../escape.md', text: 'x' }] },
    }),
  });
  assert.equal(out.status, 422, 'refused Invalid, as the package refuses it');
  fs.rmSync(path.join(LIBRARY, 'filed'), { recursive: true });
});

test('a change of a skill moves the version of every agent that gives it, and the preload switch alone does too', async () => {
  const before = { scribe: await agentVersionOf('scribe'), clerk: await agentVersionOf('clerk') };
  const { version } = await detail('user', 'mine');
  const res = await put('/api/skills/yours/mine', {
    version,
    skill: { name: 'mine', description: 'Writes a decision down.', tags: ['decision'], body: 'Write it down, dated.' },
  });
  const changed = (await res.json()) as SkillSaved;
  assert.equal(res.status, 200, JSON.stringify(changed));
  assert.equal(changed.draft!.description, 'Writes a decision down.');
  assert.notEqual(changed.version, version);
  const after = { scribe: await agentVersionOf('scribe'), clerk: await agentVersionOf('clerk') };
  assert.notEqual(after.scribe, before.scribe);
  assert.notEqual(after.clerk, before.clerk);
  const on = await put('/api/skills/yours/mine', { version: changed.version, preload: true });
  const switched = (await on.json()) as SkillSaved;
  assert.equal(on.status, 200, JSON.stringify(switched));
  assert.equal(switched.skill.preload, true);
  assert.equal(switched.skill.cost!.perTurn, switched.skill.cost!.listed + switched.skill.cost!.body);
  assert.notEqual(await agentVersionOf('clerk'), after.clerk);
  const off = await put('/api/skills/yours/mine', { version: switched.version, preload: false });
  assert.equal(off.status, 200);
  assert.equal(
    fs.readFileSync(path.join(LIBRARY, 'mine', 'SKILL.md'), 'utf8'),
    '---\nname: mine\ndescription: Writes a decision down.\ntags: [ decision ]\n---\nWrite it down, dated.\n',
  );
});

test('REFUSED at shipped defaults: a name that is not a folder-safe id, a clash with a skill of your library, a frontmatter the card reader refuses', async () => {
  await refused(send('/api/skills/yours', { skill: { ...NOTES, name: '../agents' } }), 422, 'Invalid');
  await refused(send('/api/skills/yours', { skill: { ...NOTES, name: 'Tidy Notes' } }), 422, 'Invalid');
  await refused(send('/api/skills/yours', { skill: { ...NOTES, name: 'mine' } }), 422, 'Invalid');
  await refused(send('/api/skills/yours', { skill: { ...NOTES, name: 'fresh', description: '' } }), 422, 'Invalid');
  await refused(send('/api/skills/yours', { skill: { ...NOTES, name: 'fresh', tags: [] } }), 422, 'Invalid');
  await refused(send('/api/skills/yours', { skill: { ...NOTES, name: 'fresh', description: 'one\npreload: true' } }), 422, 'Invalid');
  assert.equal(fs.existsSync(path.join(LIBRARY, 'fresh')), false);
});

test('REFUSED at shipped defaults: a change at a version the skill has moved on from, of a skill not there, or under another name', async () => {
  const { version } = await detail('user', 'always');
  fs.appendFileSync(path.join(LIBRARY, 'always', 'SKILL.md'), 'Edited by hand.\n');
  await refused(put('/api/skills/yours/always', { version, preload: false }), 409, 'Conflict');
  await refused(put('/api/skills/yours/gone', { version, preload: false }), 422, 'Invalid');
  const now = (await detail('user', 'always')).version;
  await refused(put('/api/skills/yours/always', { version: now, skill: { ...NOTES, name: 'renamed' } }), 422, 'Invalid');
  await refused(put('/api/skills/yours/always', { version: now, skill: { ...NOTES, name: 'always', examples: [] } }), 422, 'Invalid');
  await refused(put('/api/skills/yours/always', { version: now }), 400, 'BadRequest');
  await refused(put('/api/skills/yours/always', { preload: true }), 422, 'Invalid');
  await refused(put('/api/skills/yours/always', { version: now, preload: 'yes' }), 400, 'BadRequest');
  await refused(send('/api/skills/yours', { skill: { ...NOTES, name: 'fresh', tags: 'notes' } }), 400, 'BadRequest');
});

test("a skill's copy command, run as the page gives it, puts the folder under its name where the skills folder is not there yet, in a checkout whose path has a space and a quote", async () => {
  const checkout = path.join(scratch('nemia-api-skills-copy-'), "Jo's work", 'repo');
  fs.mkdirSync(path.join(checkout, '.claude'), { recursive: true });
  const into = path.join(checkout, '.claude', 'skills');
  const run = () => execFileSync('sh', ['-c', skillCopyCommand(path.join(LIBRARY, 'mine'), into)], { stdio: ['ignore', 'pipe', 'pipe'] });
  run();
  assert.deepEqual(fs.readdirSync(into), ['mine'], 'the folder is copied under its name, not spilled into skills/');
  assert.equal(
    fs.readFileSync(path.join(into, 'mine', 'SKILL.md'), 'utf8'),
    fs.readFileSync(path.join(LIBRARY, 'mine', 'SKILL.md'), 'utf8'),
  );
  run();
  assert.deepEqual(fs.readdirSync(path.join(into, 'mine')), ['SKILL.md'], 'copied again, it lands on the same folder, not inside it');
});

test("REFUSED at shipped defaults: a write of the repository's skills, which the library does not hold (404)", async () => {
  const theirs = snapshotOf(THEIRS);
  const res = await put('/api/skills/repo/review', { version: 'x', preload: true });
  assert.equal(res.status, 422, 'the library holds no repository skill');
  assert.deepEqual(snapshotOf(THEIRS), theirs, 'nothing is written into the checkout');
});

function snapshotOf(dir: string) {
  return Object.fromEntries(
    (fs.readdirSync(dir, { recursive: true }) as string[])
      .sort()
      .filter((f) => fs.statSync(path.join(dir, f)).isFile())
      .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]),
  );
}

test("the picker finds a skill and the agents of yours that give it through the app's Agent and Skill doors: one held only by the doors is listed in yours, given by its agent", async () => {
  const { app: own, runtime: ownRuntime } = appOf(Layer.mergeAll(liveOf(), agentDoorMemory(), skillDoorMemory()));
  const agent = 'keeper' as Parameters<AgentDoorShape['agents']['write']>[0];
  const kept = 'kept-notes' as Parameters<SkillDoorShape['skills']['write']>[0];
  await ownRuntime.runPromise(
    Effect.gen(function* () {
      yield* (yield* SkillDoor).skills.write(
        kept,
        { name: kept, description: 'Keeps a note, one fact a line.', body: 'Keep it.' },
        undefined,
        LIBRARY,
        { anywhere: true },
      );
      yield* (yield* AgentDoor).agents.write(
        agent,
        { name: agent, description: 'Use it when a note is to be kept.', skills: kept, keys: {}, body: 'Keep the note.' },
        undefined,
        { dir: path.join(root, 'workflows', 'agents'), anywhere: true },
      );
    }),
  );
  assert.equal(fs.existsSync(path.join(LIBRARY, kept)), false, 'the skill is held by the door, not on disk');
  const res = { status: 200, json: async () => listed(onRepo(own)) };
  assert.equal(res.status, 200);
  const places = await res.json();
  assert.deepEqual(
    places.find((p) => p.from === 'user')?.skills.map((s) => [s.name, s.usedBy]),
    [[kept, [agent]]],
    "yours are the door's skills alone, each with the door's agents that give it",
  );
});

/** The cell of `row` under the column `name` of `table`. */
const cellOf = (table: Table, row: Table['rows'][number], name: string) =>
  row.cells[table.columnDefinitions.findIndex((c) => c.name === name)];

test('the skills asked as a Table answer the columns of a skill, a row per skill of the page with its metadata alone, and a line each', async () => {
  const URL = '/api/namespaces/default/skills';
  const res = await app.request(URL, { headers: { accept: TABLE_ACCEPT } });
  assert.equal(res.status, 200);
  const table = (await res.json()) as Table;
  assert.equal(table.kind, 'Table');
  assert.deepEqual(
    table.columnDefinitions.filter((c) => c.priority === 0).map((c) => c.name),
    ['Name', 'Origin', 'Held in', 'Description', 'Note', 'Factories'],
  );
  const list = (await (await app.request(URL)).json()) as SkillList;
  assert.equal(list.kind, 'SkillList', 'a list asked for no Table is the SkillList');
  assert.ok(list.items.length > 0);
  assert.deepEqual(
    table.rows.map((row) => cellOf(table, row, 'Name')),
    list.items.map((s) => s.metadata.name),
  );
  assert.ok(
    table.rows.every((row) => !JSON.stringify(row.object).includes('"spec"')),
    "a row's object is the skill's metadata alone",
  );
  const lines = tableLines(table, { wide: false, showLabels: false, columns: [] });
  assert.equal(lines.length, list.items.length + 1, 'a header, then a line per skill');
  const shared = list.items.find((s) => s.metadata.name === 'shared');
  assert.ok(shared, "the repository's skill planted above is listed");
  const line = lines.find((l) => l.startsWith('shared '));
  assert.ok(line?.includes(shared.status.origin));
  assert.ok(line?.includes("The repository's."), 'its description');
});
