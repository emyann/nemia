/**
 * The library's writers on the api, held to the one spec the command line parses too: each route of `agents write`, `agents copy`,
 * `agents rm`, `agents run`, `skills write`, `workflows write` and `workflows rm`, sent as the board sends it, hands its entry's
 * handler only the keys its spec gives a handler — its positionals and its flags but those the command line alone takes — and is
 * answered as it would be. The package's `test/writers-cli.test.ts` holds the command line to the same keys. And a name yours has taken
 * is refused in `workflowTaken`'s one sentence by the Workflow's `create`, the one route the board and `nemia apply -f workflow.yaml` (the
 * client's, `apps/cli`) both write through. A factory's tree, the writers' place `factory`, is the command line's alone: each writer's
 * route refuses it before its handler.
 */
import { root } from '../../test/harness.ts';
import { test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { scratch } from 'test-kit/scratch';
import { TEAM } from '../../test/team.ts';
import { COMMANDS, workflowTaken } from 'agent-orchestrator';
import { addFactory } from 'agent-orchestrator/testing';
import type { Workflow } from 'objects';
import { app } from '../app.ts';

type Command = (typeof COMMANDS)[number];

const STORE = path.join(root, 'workflows');
fs.cpSync(path.join(TEAM, 'agents'), path.join(STORE, 'agents'), { recursive: true });
fs.cpSync(path.join(TEAM, 'skills'), path.join(STORE, 'skills'), { recursive: true });
fs.cpSync(path.join(TEAM, 'dev'), path.join(STORE, 'dev'), { recursive: true });

const json = { 'content-type': 'application/json' };
const sent = (method: string, url: string, body: unknown) => app.request(url, { method, headers: json, body: JSON.stringify(body) });

/** The keys an entry's handler may be handed by either side: its positionals, and its flags but those the command line alone takes. */
const handlerKeys = (command: Command) =>
  new Set([
    ...command.spec.positionals.map((p) => p.key),
    ...command.spec.flags.flatMap((f) => (f.only?.side !== 'cli' && f.key !== undefined ? [f.key] : [])),
  ]);

/** The answer to `request`, and the arguments each call of `name`'s handler was handed meanwhile, the handler run as it is. */
async function watched(t: TestContext, name: string, request: () => Response | Promise<Response>) {
  const command = COMMANDS.find((c) => c.name === name)!;
  const watch = vi.spyOn(command, 'handler');
  try {
    const res = await request();
    return { res, handed: watch.mock.calls.map(([args]) => args) };
  } finally {
    watch.mockRestore();
  }
}

/**
 * The keys the objects' handlers hand an entry beside its spec's (definitions/): those only the api ever handed, which left the specs when
 * the routes that took them retired (`OBJECTS_HAND` in the orchestrator's writers-cli.test.ts).
 */
const OBJECTS_HAND = new Set(['draft', 'schema', 'repo', 'change', 'copy', 'builtin', 'readme', 'files']);

/** The body `res` answered, its status `status`, and each call of `name`'s handler handed only keys its spec gives a handler. */
async function heldToSpec(t: TestContext, name: string, status: number, request: () => Response | Promise<Response>) {
  const { res, handed } = await watched(t, name, request);
  const body = (await res.json()) as Record<string, unknown>;
  assert.equal(res.status, status, `${name}: ${JSON.stringify(body)}`);
  assert.ok(handed.length > 0, `${name}'s route reached its handler`);
  const keys = handlerKeys(COMMANDS.find((c) => c.name === name)!);
  for (const args of handed)
    assert.deepEqual(
      Object.keys(args).filter((key) => !keys.has(key) && !OBJECTS_HAND.has(key)),
      [],
      `${name}'s route hands its handler only keys its spec gives one`,
    );
  return body;
}

const versionOf = (body: Record<string, unknown>) => (body.metadata as { resourceVersion: string }).resourceVersion;
const D = '/api/namespaces/default';
