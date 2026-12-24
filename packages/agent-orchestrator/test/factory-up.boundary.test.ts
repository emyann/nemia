/**
 * `nemia up` as a person runs it brings a factory made from a template to it: a process of its own, on a scratch store where
 * `nemia factory add --template` filed the factory's record alone, renders its base, seeds its tree and writes its status, with no
 * other verb run. The same daemon finds, as it starts, the edit made by hand to another factory's file while none ran.
 * `WF_VERIFY_REST=1` judges in full every run a pass answers from its memo, in the child as in any test that ticks a store.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { execFileSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { nodeChild } from './child.ts';
import { scratch } from 'test-kit/scratch';
import { typed } from './typed.ts';
import { builtinGitPlace, engine } from '../src/runner.ts';
import { teamCopy } from './team.ts';
import { WAITED } from 'agent-runtime/testing';
import { Effect } from 'effect';
import { isOutsideEdit } from 'objects';
import { auditRead, outsideEditsNoticed } from '../src/runner.ts';
import { atStore, factoriesNow, plantFactory, readStatus } from '../testing.ts';

const PKG = path.join(import.meta.dirname, '..');
const BIN = path.join(PKG, 'bin', 'nemia.ts');

test(
  'nemia up runs the factory controller: a factory nemia factory add --template filed gets its status, its read-only base and its tree',
  WAITED,
  async (t) => {
    const root = scratch('wf-factory-up-');
    const env = {
      ...process.env,
      WF_ROOT: root,
      AE_ROOT: path.join(root, 'engine'),
      WF_MAX_CONCURRENT: '2',
      WF_MAX_RUNS: '2',
      WF_VERIFY_REST: '1',
      OTEL_EXPORTER_OTLP_ENDPOINT: '',
    };
    const nemia = (...args: string[]) =>
      execFileSync(process.execPath, [BIN, ...args], { cwd: root, env, stdio: ['ignore', 'pipe', 'pipe'] });
    const step = path.join(root, 'factories', 'edited', 'tree', 'workflows', 'dev', 'plan.md');
    fs.mkdirSync(path.dirname(step), { recursive: true });
    fs.writeFileSync(step, 'Plan it.\n');
    plantFactory(root, 'edited', JSON.stringify({ volumes: [], instruction: { store: true } }));
    await atStore(root, outsideEditsNoticed({ stillAsked: 0 }));
    fs.writeFileSync(step, 'Plan it twice.\n');
    const outside = () =>
      factoriesNow(
        root,
        Effect.map(auditRead({ limit: null }), ({ items }) => items.filter(isOutsideEdit).map((edit) => edit.objectRef)),
      );
    const repo = scratch('wf-factory-up-repo-');
    fs.renameSync(teamCopy(), path.join(repo, 'workflows'));
    execFileSync('git', ['init', '-q'], { cwd: repo, stdio: 'ignore' });
    const template = path.join(scratch('wf-factory-up-template-'), 'team');
    nemia('template', 'export', template, '--from', repo);
    await typed(
      ['factory', 'add', 'shaped', '--template', template, '--volume', `${repo}:rw`],
      engine(env),
      undefined,
      builtinGitPlace,
      env,
    );
    const folder = path.join(root, 'factories', 'shaped');
    assert.deepEqual(
      fs.existsSync(folder) ? fs.readdirSync(folder) : [],
      ['harness', 'skills.json'],
      "apply files the factory file, the folder the harness keeps its trust of the factory in, and the factory's list of skills",
    );
    const up = nodeChild(`process.argv = [process.argv[0], ${JSON.stringify(BIN)}, 'up']; await import(${JSON.stringify(BIN)});`, env);
    t.onTestFinished(() => {
      up.child.kill();
    });
    const tree = path.join(folder, 'tree', 'factory.json');
    await up.until(
      () => readStatus(root, 'shaped') !== undefined && fs.existsSync(tree),
      "the controller writes the factory's status and seeds its tree",
    );
    const written = readStatus(root, 'shaped');
    assert.ok(written, 'the status is a record');
    assert.equal(written.version, '0.1.0');
    assert.deepEqual(
      written.conditions.map((c) => `${c.type} ${c.reason}`),
      ['Applied Rendered', 'ConflictsPending NoUpgrade'],
    );
    assert.equal(fs.statSync(path.join(folder, 'applied', 'factory.json')).mode & 0o222, 0, 'the base is read-only');
    await up.until(() => outside().length > 0, 'the daemon records the edit made while it was stopped');
    assert.deepEqual(outside(), [{ resource: 'workflows', name: 'dev', namespace: 'edited' }], 'and none of what it wrote itself');
  },
);
