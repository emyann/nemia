/**
 * sdlc's janitor, from the groom check to the cleaning (`workflows/janitor/groom.ts`, then `clean.ts`), in the served world
 * `janitor-world.ts` holds: the groom check reads a planted inbox and changes no card; once a person approved, `node clean.ts <the
 * check's files>` removes the cards done or replaced, amends the stale one and names the card rewritten since as skipped. A refusal is
 * held by its exit and by the inbox, never by its words.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { SDLC } from './template.ts';
import { inbox, janitorRun, typed } from './janitor-world.ts';
import { cardText, plantCard } from 'agent-orchestrator/testing';

const DIR = path.join(SDLC, 'workflows', 'janitor');

const LONG_AGO = new Date('2026-01-05T10:00:00Z');

/** Plants the card `name` in the inbox of `root`, filed long ago in the factory acme. */
function plant(root: string, name: string, body: string) {
  const dir = path.join(root, 'inbox');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `${name}.md`);
  fs.writeFileSync(file, `---\nfactory: acme\nworkflow: build\n---\n${body}`);
  fs.utimesSync(file, LONG_AGO, LONG_AGO);
}

/** A scratch repository whose `main` holds one commit: that commit's hash and the repository. */
function repository() {
  const dir = scratch('nemia-clean-repo-');
  const git = (...args: string[]) => {
    const ran = spawnSync('git', ['-c', 'user.name=t', '-c', 'user.email=t@t', ...args], { cwd: dir, encoding: 'utf8', timeout: 30_000 });
    assert.equal(ran.status, 0, ran.stderr);
    return ran.stdout.trim();
  };
  git('init', '-q', '-b', 'main');
  git('commit', '-q', '--allow-empty', '-m', 'landed');
  return { dir, onBase: git('rev-parse', 'HEAD') };
}

/** A verdict on `card`, with `over` written over its fields. */
const verdict = (card: string, word: string, over: Record<string, unknown> = {}) => ({
  card,
  verdict: word,
  why: `why ${card}`,
  commit: '',
  by: '',
  facts: [],
  ...over,
});

/** `script` run over `args` in the world `env`, in `repo`, with `over` written over its environment. */
function run(script: string, env: NodeJS.ProcessEnv, repo: string, args: string[], over: NodeJS.ProcessEnv) {
  const ran = spawnSync(process.execPath, [path.join(DIR, script), ...args], {
    cwd: repo,
    env: { ...env, WF_WORKSPACE: repo, WF_BASE_REF: 'main', ...over },
    encoding: 'utf8',
    timeout: 120_000,
  });
  return { code: ran.status, out: ran.stdout, err: ran.stderr };
}

/** The janitor's world with a planted inbox, grooming run on it: what a person sees at Argus's gate. */
async function approved(t: Parameters<typeof janitorRun>[0]) {
  const { env, root, wf } = await janitorRun(t);
  const { dir: repo, onBase } = repository();
  const groomed = scratch('nemia-clean-groomed-');
  const cleaned = scratch('nemia-clean-cleaned-');
  plant(root, 'move-the-reads-st4l', 'Move the reads to src/old.ts\n');
  plant(root, 'land-the-thing-d0n3', 'Land the thing\n');
  plant(root, 'an-old-idea-r3pl', 'An old idea\n');
  plant(root, 'still-good-st4n', 'Still good\n');
  plant(root, 'rewritten-after-r3wr', 'Land the other thing\n');
  const before = inbox(root);
  const closeout = path.join(scratch('nemia-clean-closeout-'), 'closeout.json');
  fs.writeFileSync(
    closeout,
    JSON.stringify({
      outcome: 'done',
      summary: 's',
      report: '# r',
      cards: [],
      period: { from: '2026-09-15', to: '2026-09-28' },
      against: { from: '2026-09-01', to: '2026-09-14' },
      verdicts: [
        verdict('move-the-reads-st4l', 'stale', { facts: [{ was: 'src/old.ts', now: 'src/new.ts', why: 'moved' }] }),
        verdict('land-the-thing-d0n3', 'done', { commit: onBase }),
        verdict('an-old-idea-r3pl', 'replaced', { by: 'the card new-idea-x1y2' }),
        verdict('still-good-st4n', 'standing'),
        verdict('rewritten-after-r3wr', 'done', { commit: onBase }),
      ],
    }),
  );
  const groom = run('groom.ts', env, repo, [closeout], { WF_ARTIFACTS: groomed, WF_RUN: wf });
  assert.equal(groom.code, 0, groom.err);
  const clean = (folder: string = groomed) => run('clean.ts', env, repo, [folder], { WF_ARTIFACTS: cleaned });
  return { env, root, before, groomed, cleaned, clean };
}

test('before the approval every card stands; after it the cleaning removes, amends and names the card written since', async (t) => {
  const { root, before, cleaned, clean } = await approved(t);
  assert.deepEqual(inbox(root), before, 'grooming changes no card');
  const rewritten = (cardText(root, 'rewritten-after-r3wr') ?? '').replace('other thing', 'other thing, as a person rewrote it');
  plantCard(root, 'rewritten-after-r3wr', rewritten, LONG_AGO.toISOString());

  const first = clean();
  assert.equal(first.code, 0, first.err);
  const after = inbox(root);
  assert.deepEqual(Object.keys(after).sort(), ['move-the-reads-st4l.md', 'rewritten-after-r3wr.md', 'still-good-st4n.md']);
  assert.ok(after['move-the-reads-st4l.md'].trimEnd().endsWith('Move the reads to src/new.ts'), 'the stale card reads as amended');
  assert.ok(after['move-the-reads-st4l.md'].includes('factory: acme'), 'its frontmatter is kept');
  assert.equal(after['still-good-st4n.md'], before['still-good-st4n.md'], 'the standing card is as it was');
  assert.equal(after['rewritten-after-r3wr.md'], rewritten, 'the rewritten card is as rewritten');
  const report = fs.readFileSync(path.join(cleaned, 'clean.md'), 'utf8');
  for (const text of [first.out, report]) assert.ok(text.includes('rewritten-after-r3wr'), 'the rewritten card is named as skipped');

  const again = clean();
  assert.equal(again.code, 0, again.err);
  assert.deepEqual(inbox(root), after, 'run again, it changes nothing more');
});

test('a card a person removed before the cleaning ran is skipped, named, and not a failure', async (t) => {
  const { env, root, clean } = await approved(t);
  const removed = typed(env, ['delete', 'cards/land-the-thing-d0n3']);
  assert.equal(removed.code, 0, removed.err);
  const ran = clean();
  assert.equal(ran.code, 0, ran.err);
  assert.ok(ran.out.includes('land-the-thing-d0n3'), 'the card gone is named');
  assert.equal(inbox(root)['an-old-idea-r3pl.md'], undefined, 'the others are still cleaned');
});

test('REFUSED: no files folder, or one with no plan, exits 1 and changes no card', async (t) => {
  const { root, before, clean } = await approved(t);
  const empty = scratch('nemia-clean-empty-');
  for (const folder of ['', empty]) {
    assert.equal(clean(folder).code, 1);
    assert.deepEqual(inbox(root), before);
  }
});

test('REFUSED: a plan whose stale action names no file exits 1 and changes no card', async (t) => {
  const { root, before, groomed, clean } = await approved(t);
  const file = path.join(groomed, 'groom', 'plan.json');
  const plan = JSON.parse(fs.readFileSync(file, 'utf8'));
  for (const action of plan.actions) if (action.verdict === 'stale') action.file = null;
  fs.writeFileSync(file, JSON.stringify(plan));
  assert.equal(clean().code, 1);
  assert.deepEqual(inbox(root), before);
});
