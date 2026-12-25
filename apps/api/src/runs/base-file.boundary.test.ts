/**
 * A picture of a real repository served as it was at a run's base (`GET /api/runs/:name/base/files/:file`), identical to what was
 * committed, once the run's branch has changed it; and a link committed there refused. A boundary test: only git holds a picture's bytes
 * and a link, so the place is the git place, the engine the runtime's stand-in.
 */
import { root } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { testEngine } from 'agent-runtime/testing';
import { gitPlaceLayer } from 'agent-orchestrator';
import { plantRun, testPlace } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { appOver, eachTest } from '../../test/placed.ts';

const stand = eachTest(testPlace);
const engine = eachTest(testEngine);

/** A PNG's signature, then every byte there is, `salt` telling two apart. */
const picture = (salt: number) =>
  Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a, salt, ...Array.from({ length: 4096 }, (_, i) => i % 256)]);

test('a picture the run changed is served byte for byte as its base has it; REFUSED: a link at the base, and a path through one', async () => {
  const repo = scratch('nemia-api-base-git-');
  const git = (...args: string[]) =>
    execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', ...args], { cwd: repo, encoding: 'utf8' }).trim();
  const shot = path.join(repo, 'docs', 'shot.png');
  git('init', '-q', '-b', 'main');
  fs.mkdirSync(path.dirname(shot));
  fs.writeFileSync(shot, picture(1));
  fs.symlinkSync('docs/shot.png', path.join(repo, 'link.png'));
  fs.symlinkSync('docs', path.join(repo, 'way'));
  git('add', '-A');
  git('commit', '-q', '-m', 'before');
  const baseRef = git('rev-parse', 'HEAD');
  git('switch', '-q', '-c', 'wf/base-git/run');
  fs.writeFileSync(shot, picture(2));
  git('commit', '-q', '-am', 'after');
  const id = 'base-git';
  const run = { id, repo, workspace: repo, baseRef, branch: 'main', isolate: true, brief: 'Draw it.', steps: {} };
  plantRun(root, id, JSON.stringify({ ...run, workflowDir: path.join(root, 'no-such-workflow'), createdAt: '2026-12-02T06:00:00.000Z' }));
  const read = (file: string) =>
    appOver(engine(), stand(), gitPlaceLayer).request(`/api/runs/${id}/base/files/${encodeURIComponent(file)}`);

  const served = await read('docs/shot.png');
  assert.equal(served.status, 200, await served.clone().text());
  assert.equal(served.headers.get('content-type'), 'image/png');
  assert.ok(Buffer.from(await served.arrayBuffer()).equals(picture(1)));
  for (const file of ['link.png', 'way/shot.png']) assert.equal((await read(file)).status, 404, file);
});
