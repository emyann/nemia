/**
 * A command the client holds (`objects`' `COMMAND_WORDS`) is no name of this CLI's: typed here it prints the help, reaches no handler
 * and writes nothing, so a verb the client moved is run by the client alone.
 */
import { describe, test, vi, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { COMMAND_WORDS } from 'objects';
import { testEngine } from 'agent-runtime/testing';
import { eachTest } from './placed.ts';
import { scratch } from 'test-kit/scratch';
import { main } from '../src/cli/main.ts';
import { HELP } from '../src/cli/flags.ts';
import { TABLE } from '../src/runner.ts';
import { engineOf } from '../src/runtime-client.ts';
import type { Env } from '../src/config/config.store.ts';

const ROOT = scratch('wf-moved-commands-');
process.env.NEMIA_DAEMON_START = 'off';
const ENV: Env = { ...process.env, WF_ROOT: ROOT, WF_VERIFY_REST: '1' };
type Command = import('../src/command/entry.verb.ts').Command;

/** The engine's stand-in, new for each test and with no task. */
const engine = eachTest(testEngine);

const YOURS = path.join(ROOT, 'workflows');

/** What this CLI's `main` printed on stdout for `nemia <argv>`, or the class it was refused as. */
async function said(_t: TestContext, ...argv: string[]) {
  const log = vi.spyOn(console, 'log');
  const err = vi.spyOn(console, 'error');
  const out = () => log.mock.calls.map((args) => args.join(' '));
  try {
    await main(argv, engineOf(engine().layer), undefined, undefined, ENV);
    return { out: out().join('\n') } satisfies { out: string; refused?: string };
  } catch (e) {
    return { out: out().join('\n'), refused: (e as { _tag?: string })._tag ?? 'defect' } satisfies { out: string; refused?: string };
  } finally {
    log.mockRestore();
    err.mockRestore();
  }
}

/** The files under `dir` and their text, none where it is not there. */
const snapshot = (dir: string) =>
  (fs.existsSync(dir)
    ? Object.fromEntries(
        (fs.readdirSync(dir, { recursive: true }) as string[])
          .sort()
          .filter((f) => fs.statSync(path.join(dir, f)).isFile())
          .map((f) => [f, fs.readFileSync(path.join(dir, f), 'utf8')]),
      )
    : {}) satisfies Record<string, string>;

/** The entry of the table `name` names, none for a command the client alone runs. */
const entry = (name: string) => TABLE.find((c) => c.name === name) as Command | undefined;

describe("a command the client holds is no name of this CLI's: typed here, it prints the help, reaches no handler and writes nothing", () => {
  for (const { name } of COMMAND_WORDS)
    test(`nemia ${name}`, async (sub) => {
      const handed: unknown[] = [];
      const held = entry(name) as unknown as { handler: (args: unknown) => never } | undefined;
      const handler =
        held &&
        // oxlint-disable-next-line landmines-testing/no-test-doubles -- a handler reached throws, writing nothing
        vi.spyOn(held, 'handler').mockImplementation((args: unknown) => {
          handed.push(args);
          throw new Error('handed');
        });
      const before = snapshot(YOURS);
      const { out, refused } = await said(sub, ...name.split(' '), 'x');
      handler?.mockRestore();
      assert.equal(refused, undefined, refused);
      assert.equal(out, HELP, `nemia ${name} prints the help`);
      assert.deepEqual(handed, [], `nemia ${name} reaches no handler here`);
      assert.deepEqual(snapshot(YOURS), before, `nemia ${name} writes nothing here`);
    });
});
