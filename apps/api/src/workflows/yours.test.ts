/**
 * `GET /api/server?include=store` (yours.ts): your store's folders under the root of the app asked, and the line that files a factory,
 * off the table.
 */
import '../../test/harness.ts';
import { root, seatPerson } from '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import path from 'node:path';
import { Layer } from 'effect';
import { COMMANDS, commandLine } from 'agent-orchestrator';
import { scratch } from 'test-kit/scratch';
import { app, appOf, liveOf } from '../app.ts';
import { StoreRoot } from '../store.ts';
import type { YourStore } from './yours.ts';

/** `GET /api/server?include=store`, asked through `on`. */
const storeOn = async (on: typeof app) => {
  const res = await on.request('/api/server?include=store');
  assert.equal(res.status, 200);
  return ((await res.json()) as { store: YourStore }).store;
};

test("GET /api/server?include=store answers your folders under the app's store root, each absolute, and the table's lines that file a factory and turn Nemia on", async () => {
  const fileFactory = commandLine(
    COMMANDS.find((c) => c.name === 'factory add')!,
    {},
    { volumes: '<path|url>:rw' },
  );
  assert.equal(fileFactory, 'nemia factory add <name> --volume <path|url>:rw');
  const turnOnNemia = 'nemia apply -f binding.yaml -n <factory>';
  assert.deepEqual(await storeOn(app), {
    workflows: path.join(root, 'workflows'),
    agents: path.join(root, 'workflows', 'agents'),
    skills: path.join(root, 'workflows', 'skills'),
    fileFactory,
    turnOnNemia,
  });
  const home = scratch('nemia-api-yours-home-');
  seatPerson(home);
  const { app: own } = appOf(Layer.merge(liveOf(), Layer.succeed(StoreRoot)(home)));
  assert.deepEqual(
    await storeOn(own),
    {
      workflows: path.join(home, 'workflows'),
      agents: path.join(home, 'workflows', 'agents'),
      skills: path.join(home, 'workflows', 'skills'),
      fileFactory,
      turnOnNemia,
    },
    "an app over another root answers that root, not the package's HOME",
  );
});
