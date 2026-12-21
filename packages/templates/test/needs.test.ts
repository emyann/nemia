/**
 * sdlc's machine needs (`spec.needs` of `build` and `quick`), as a factory gets them: filled each way of landing in each workflow's
 * WORKFLOW.md frontmatter, where the daemon reads them, and run as the sweep runs a check (`sh -c`). Where `github` is true a run
 * needs gh on the PATH, signed in with the `workflow` scope, and a git identity, which the account fills; where it is false nothing
 * of GitHub holds a run: the two gh checks are met, whatever the machine has. Either way a run needs the Chromium the steps' browser
 * tools open (`browser`), checked and fixed in the factory's repository (`scope: repository`) by the carried `needs.ts`, whose fix
 * the server runs. Where `github` is true, a run needs its factory to have added the `github` MCP server (`github-server`), asked of
 * the api by `nemia get`; where it is false, nothing.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { spawnSync } from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import yaml from 'js-yaml';
import { scratch } from 'test-kit/scratch';
import { factoryText } from 'agent-orchestrator/testing';
import { pageFilled } from 'agent-orchestrator/workflow';
import { renderedSdlc } from './template.ts';

/** A need as the page's frontmatter holds it, as far as this test reads it. */
type Need = {
  name: string;
  check: string;
  fills?: string;
  scope?: string;
  fixes?: Array<{ command: string; code?: string; kind?: string }>;
};

/** The two workflows that land a change, and so need what landing on GitHub takes. */
const LANDING = ['build', 'quick'];

/**
 * The needs a workflow's WORKFLOW.md declares in its frontmatter (`needs:`), filled with the factory's settings as the daemon reads
 * them, none where it has no frontmatter.
 */
function needsOf(tree: string, workflow: string, store: string) {
  const held = (JSON.parse(factoryText(store, 'sdlc') ?? '{}') as { settings?: Record<string, string | number | boolean> }).settings;
  const text = pageFilled(fs.readFileSync(path.join(tree, 'workflows', workflow, 'WORKFLOW.md'), 'utf8'), held);
  const block = /^---\n([\s\S]*?)\n---\n/.exec(text);
  return block?.[1] === undefined ? [] : ((yaml.load(block[1]) as { needs?: Need[] }).needs ?? []);
}

/** The exit of `check` run as the sweep runs one, on a PATH that holds no gh, from a scratch folder. */
function checked(check: string, carried: string) {
  const bin = scratch('nemia-needs-bin-');
  fs.symlinkSync(process.execPath, path.join(bin, 'node'));
  const ran = spawnSync('/bin/sh', ['-c', check], {
    cwd: scratch('nemia-needs-cwd-'),
    env: { PATH: bin, HOME: scratch('nemia-needs-home-'), WF_CARRIED_FILES: carried },
    encoding: 'utf8',
    timeout: 30_000,
  });
  return ran.status;
}

for (const github of [true, false]) {
  test(`with ${github ? 'github-landing' : 'local-landing'}, build and quick declare gh, its sign-in and the git identity it fills, in their WORKFLOW.md`, async () => {
    const { tree, store } = await renderedSdlc([], github ? 'github' : 'local');
    const carried = path.join(tree, 'workflows', 'carried');
    for (const workflow of LANDING) {
      const needs = needsOf(tree, workflow, store);
      assert.deepEqual(
        needs.map((need) => need.name),
        ['gh', 'gh-sign-in', 'git-identity', 'github-server', 'browser'],
        workflow,
      );
      const of = (name: string) => needs.find((need) => need.name === name);
      assert.equal(of('git-identity')?.fills, 'git-identity', `${workflow}'s identity fills the git place's need`);
      assert.match(of('gh')?.fixes?.[0]?.command ?? '', /needs\.ts" install-gh$/);
      assert.match(of('git-identity')?.fixes?.[0]?.command ?? '', /needs\.ts" identity/);
      const signIn = of('gh-sign-in')?.fixes?.[0];
      assert.match(signIn?.command ?? '', /--scopes workflow <\/dev\/null && gh auth setup-git$/);
      assert.ok(new RegExp(signIn?.code ?? '^$').test('AB12-CD34'), `${workflow}'s sign-in reads a device code`);
      assert.doesNotMatch(JSON.stringify(needs), /\$\{\{/, 'every setting is written with its value');
      for (const name of ['gh', 'gh-sign-in'])
        assert.equal(checked(of(name)?.check ?? 'exit 9', carried) === 0, !github, `${workflow}'s ${name} check, gh absent`);
    }
  });
}

test("build and quick declare a browser checked in the repository by the browser tools' own Playwright, its fix the server runs, any Chromium meeting it where the repository holds none", async () => {
  const { tree, store } = await renderedSdlc([]);
  const carried = path.join(tree, 'workflows', 'carried');
  for (const workflow of LANDING) {
    const browser = needsOf(tree, workflow, store).find((need) => need.name === 'browser');
    assert.equal(browser?.scope, 'repository', `${workflow}'s browser is checked and fixed in the factory's repository`);
    assert.equal(browser?.fixes?.[0]?.kind, undefined, `${workflow}'s browser is installed by the server, not typed by a person`);
    assert.match(browser?.fixes?.[0]?.command ?? '', /needs\.ts" browser --install$/);
    const home = scratch('nemia-needs-home-');
    const repo = scratch('nemia-needs-repo-');
    const ran = () =>
      spawnSync('/bin/sh', ['-c', browser?.check ?? 'exit 9'], {
        cwd: repo,
        env: { PATH: `${path.dirname(process.execPath)}:/usr/bin:/bin`, HOME: home, WF_CARRIED_FILES: carried },
        timeout: 30_000,
      }).status;
    assert.notEqual(ran(), 0, `${workflow}'s browser is missing where Playwright keeps no Chromium`);
    fs.mkdirSync(path.join(home, '.cache', 'ms-playwright', 'chromium-1200'), { recursive: true });
    assert.equal(ran(), 0, `${workflow}'s browser is met once Playwright keeps a Chromium`);
  }
  assert.deepEqual(
    ...(LANDING.map((workflow) => needsOf(tree, workflow, store).find((need) => need.name === 'browser')) as [unknown, unknown]),
    'build and quick say the one need',
  );
});

/**
 * The exit of `check` run as the sweep runs a workflow's, told its factory (`WF_FACTORY`) and its frozen carried folder `carried`, on a
 * PATH whose `nemia` answers a get of the servers `added` and refuses any other, writing each call's words to `calls`.
 */
function checkedWith(check: string, added: readonly string[], calls: string, carried: string) {
  const bin = scratch('nemia-needs-bin-');
  fs.writeFileSync(
    path.join(bin, 'nemia'),
    [
      '#!/bin/sh',
      `echo "$*" >> '${calls}'`,
      ...added.map((name) => `[ "$1 $2 $3 $4" = "get mcpservers/${name} -n acme" ] && exit 0`),
      'exit 1',
      '',
    ].join('\n'),
    { mode: 0o755 },
  );
  return spawnSync('/bin/sh', ['-c', check], {
    cwd: scratch('nemia-needs-cwd-'),
    env: { PATH: `${bin}:/usr/bin:/bin`, HOME: scratch('nemia-needs-home-'), WF_FACTORY: 'acme', WF_CARRIED_FILES: carried },
    timeout: 30_000,
  }).status;
}

test('github-server is missing where github-landing is attached and the factory has not added the server, met once it has, and met with no ask where it is not', async () => {
  const on = await renderedSdlc([], 'github');
  const off = await renderedSdlc();
  for (const workflow of LANDING) {
    const check = needsOf(on.tree, workflow, on.store).find((need) => need.name === 'github-server')?.check ?? 'exit 9';
    const calls = path.join(scratch('nemia-needs-calls-'), 'calls');
    assert.notEqual(
      checkedWith(check, [], calls, path.join(on.tree, 'workflows', 'carried')),
      0,
      `${workflow}: a factory that has not added github is told the need`,
    );
    assert.equal(
      checkedWith(check, ['github'], calls, path.join(on.tree, 'workflows', 'carried')),
      0,
      `${workflow}: met once the factory has added it`,
    );
    assert.deepEqual(fs.readFileSync(calls, 'utf8').trim().split('\n'), Array(2).fill('get mcpservers/github -n acme -o name'));
    const none = path.join(scratch('nemia-needs-calls-'), 'calls');
    const unneeded = needsOf(off.tree, workflow, off.store).find((need) => need.name === 'github-server')?.check ?? 'exit 9';
    assert.equal(checkedWith(unneeded, [], none, path.join(off.tree, 'workflows', 'carried')), 0, `${workflow}: no GitHub, nothing needed`);
    assert.equal(fs.existsSync(none), false, `${workflow}: and the api is not asked`);
  }
});
