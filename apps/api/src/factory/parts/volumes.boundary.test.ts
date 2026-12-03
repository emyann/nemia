/**
 * A writable volume made by a PUT (`PUT /api/namespaces/<factory>/volumes/<name>`, factory/parts/volumes.ts) is trusted for Claude Code
 * unless the request says `noTrust`: git is its whole subject, so its places are real repositories, and the trust writes the harness's
 * scratch `.claude.json`, never the person's.
 */
import { root } from '../../../test/harness.ts';
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { execFileSync } from 'node:child_process';
import { addFactory } from 'agent-orchestrator/testing';
import { scratch } from 'test-kit/scratch';
import { app } from '../../app.ts';

const notes = path.join(scratch('nemia-api-volumes-trust-notes-'), 'notes');
fs.mkdirSync(notes);

const json = { 'content-type': 'application/json' };

type Volume = import('objects').Volume;

/** What the request answered, its status asserted. */
async function answered<T>(res: Response | Promise<Response>, status = 200) {
  const answer = await res;
  const body = (await answer.json()) as T;
  assert.equal(answer.status, status, JSON.stringify(body));
  return body;
}

/** A git repository with one commit: a place whose root the git place answers, so a writable volume of it can be trusted. */
const gitRepo = (prefix: string) => {
  const repo = scratch(prefix);
  execFileSync('git', ['init', '-q', '-b', 'main'], { cwd: repo });
  execFileSync('git', ['-c', 'user.email=t@local', '-c', 'user.name=t', 'commit', '-q', '--allow-empty', '-m', 'init'], { cwd: repo });
  return repo;
};

/** The folders Claude Code trusts in the factory `forge`'s own `.claude.json`. */
const trusted = () => {
  const file = path.join(root, 'factories', 'forge', 'harness', 'claude', '.claude.json');
  if (!fs.existsSync(file)) return [];
  const projects = (JSON.parse(fs.readFileSync(file, 'utf8')) as { projects?: Record<string, { hasTrustDialogAccepted?: boolean }> })
    .projects;
  return Object.entries(projects ?? {}).flatMap(([folder, p]) => (p.hasTrustDialogAccepted === true ? [folder] : []));
};

describe('a writable volume made by a PUT is trusted for Claude Code, unless the request says noTrust', () => {
  const trusting = gitRepo('nemia-api-volumes-trust-');
  const untrusting = gitRepo('nemia-api-volumes-untrust-');
  addFactory({ name: 'forge', volumes: [`${notes}:ro`] });
  const putAt = (folder: string, query = '') =>
    app.request(`/api/namespaces/forge/volumes/${path.basename(folder).toLowerCase()}${query}`, {
      method: 'PUT',
      headers: json,
      body: JSON.stringify({ metadata: {}, spec: { path: folder, readOnly: false } }),
    });
  test('with noTrust=true its folder is left untrusted, and without it the folder is trusted', async () => {
    await answered<Volume>(putAt(untrusting, '?noTrust=true'));
    assert.equal(
      trusted().some((f) => fs.realpathSync(f) === fs.realpathSync(untrusting)),
      false,
    );
    await answered<Volume>(putAt(trusting));
    assert.equal(
      trusted().some((f) => fs.realpathSync(f) === fs.realpathSync(trusting)),
      true,
    );
  });
});
