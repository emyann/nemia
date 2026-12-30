/**
 * A program factories share, at work on a stand-in api over the folder Nemia hands it: each factory served with its own settings, state
 * folder and log; one that joins, leaves, hangs or fails holding up no other; and what the program says it works for. Which factories are
 * started and left is proved (`contracts/serving.contract.ts`); here is the wiring.
 */
import fs from 'node:fs';
import path from 'node:path';
import { onTestFinished, test } from 'vitest';
import assert from 'node:assert/strict';
import { scratch } from 'test-kit/scratch';
import { program } from '../src/index.ts';
import { saidOf } from '../src/program.ts';
import { servingShared } from '../src/serving.ts';
import { eventAt, heldClock, runOf, standIn, until, waits } from './stand-in.ts';

const setting = (name: string, value: string) => ({ name, value });

/** The program `made` serving what its folder names until the test is done, or it is stopped. */
const shared = async (made: unknown) => {
  const api = await standIn();
  const dir = scratch('sdk-serving-');
  const { clock, move, waiting } = heldClock();
  const lines: string[] = [];
  const stopped = new AbortController();
  onTestFinished(() => stopped.abort());
  let generation = 0;
  const stateOf = (name: string) => path.join(dir, 'state', name);
  const tell = (...names: readonly string[]) => {
    generation += 1;
    for (const name of names) fs.mkdirSync(stateOf(name), { recursive: true });
    const factories = names.map((name) => ({ name, stateDirectory: stateOf(name) }));
    const hidden = path.join(dir, '.told');
    fs.writeFileSync(hidden, JSON.stringify({ generation, factories }));
    fs.renameSync(hidden, path.join(dir, 'factories.json'));
  };
  const said = saidOf(made);
  assert.ok(said);
  const serve = () =>
    servingShared({ said, server: api.server, token: 'a token', clock, log: (line) => lines.push(line), signal: stopped.signal }, dir);
  const serving = () => {
    const file = path.join(dir, 'serving.json');
    return fs.existsSync(file) ? (JSON.parse(fs.readFileSync(file, 'utf8')) as { observedGeneration: number; factories: string[] }) : null;
  };
  const says = (observedGeneration: number, ...factories: readonly string[]) =>
    until(() => {
      const now = serving();
      return now?.observedGeneration === observedGeneration && now.factories.join() === factories.join();
    });
  return { api, dir, lines, move, waiting, tell, serve, says, stateOf, stop: () => stopped.abort() };
};

test('each factory is served with its own settings, its own state folder and its own lines of the log', async () => {
  const p = program({ name: 'gate', description: 'Answers.', shared: true, settings: { tone: 'string' } });
  const folders = new Map<string, string>();
  p.condition('ci', ({ factory, settings, stateDirectory, log }) => {
    folders.set(factory, stateDirectory);
    log(`one of ${factory}\ntwo ${'x'.repeat(130_000)}`);
    return { status: 'True', message: settings.tone };
  });
  const { api, lines, tell, serve, says, stateOf } = await shared(p);
  api.state.settings = [setting('tone', 'plain')];
  api.state.settingsOf.set('press', [setting('tone', 'dry')]);
  api.state.runs.set('a', runOf('a', { steps: [waits('ci')] }));
  api.state.runs.set('b', runOf('b', { steps: [waits('ci')] }, 'press'));
  tell('mill', 'press');
  void serve();
  await until(() => api.writes.length === 2);
  await says(1, 'mill', 'press');
  assert.deepEqual(
    new Map(api.writes.map(({ path: at, body }) => [at.split('/').slice(3, 6).join('/'), body.message])),
    new Map([
      ['mill/runs/a', 'plain'],
      ['press/runs/b', 'dry'],
    ]),
  );
  assert.deepEqual([folders.get('mill'), folders.get('press')], [stateOf('mill'), stateOf('press')]);
  assert.deepEqual(
    lines.filter((line) => !/^\[factory\/(mill|press)\] /.test(line)),
    [],
    'every line says which factory it is about',
  );
  const long = lines.filter((line) => line.startsWith('[factory/press] ') && line.includes('xxx'));
  assert.equal(long.length, 3, 'a line too long for one read of the log is cut, each piece named');
});

test('a factory that joins is served and one that leaves is told to end, still named until its last hook has, the others undisturbed', async () => {
  const p = program({ name: 'gate', description: 'Answers.', shared: true });
  const ends = new Map<string, () => void>();
  const aborted: string[] = [];
  p.condition('ci', async ({ factory, signal }) => {
    signal.addEventListener('abort', () => aborted.push(factory));
    await new Promise<void>((resolve) => void ends.set(factory, resolve));
    return { status: 'True' };
  });
  const { api, tell, serve, says } = await shared(p);
  for (const name of ['mill', 'press', 'yard']) api.state.runs.set(name, runOf(name, { steps: [waits('ci')] }, name));
  tell('mill', 'press');
  void serve();
  await until(() => ends.size === 2);
  tell('mill', 'yard');
  await until(() => ends.has('yard'));
  await says(2, 'mill', 'press', 'yard');
  assert.deepEqual(aborted, ['press']);
  tell('mill', 'press', 'yard');
  await says(3, 'mill', 'press', 'yard');
  const before = ends.get('press');
  before?.();
  await until(() => ends.get('press') !== before);
  await says(3, 'mill', 'yard', 'press');
  assert.deepEqual(aborted, ['press'], 'named again, it is started afresh once the hook before has ended');
  tell('mill', 'yard');
  await says(4, 'mill', 'yard', 'press');
  ends.get('press')?.();
  await says(4, 'mill', 'yard');
  ends.get('mill')?.();
  await until(() => api.writes.some(({ path: at }) => at.includes('/namespaces/mill/')));
});

test('a factory whose work fails is started again by itself, the others served meanwhile, and a file that does not read leaves all served', async () => {
  const p = program({ name: 'ear', description: 'Listens.', shared: true });
  const heard: string[] = [];
  p.condition('ci', () => ({ status: 'True' }));
  p.on('RunFailed', ({ factory }) => void heard.push(factory));
  const { api, dir, lines, move, waiting, tell, serve, says, stateOf } = await shared(p);
  tell('mill', 'press');
  void serve();
  await until(() => api.watching('events', 'press') && api.watching('events'));
  await until(() => fs.existsSync(path.join(stateOf('press'), 'events.json')));
  fs.rmSync(stateOf('press'), { recursive: true });
  fs.writeFileSync(stateOf('press'), 'no folder');
  api.emit(eventAt(1, 'r'), 'press');
  await until(() => lines.some((line) => line.startsWith('[factory/press] ear failed')));
  api.put(runOf('a', { steps: [waits('ci')] }));
  await until(() => api.writes.length === 1);
  await says(1, 'mill', 'press');
  fs.rmSync(stateOf('press'));
  fs.mkdirSync(stateOf('press'));
  await until(() => !api.watching('events', 'press') && waiting(2_000) > 1);
  move(2_000);
  await until(() => api.watching('events', 'press'));
  assert.deepEqual(heard, ['press']);
  fs.writeFileSync(path.join(dir, 'factories.json'), 'not whole');
  await until(() => lines.some((line) => line.includes('factories to serve could not be read')));
  api.put(runOf('b', { steps: [waits('ci')] }));
  await until(() => api.writes.length === 2);
});

test('stopped, it ends once every hook has', async () => {
  const p = program({ name: 'gate', description: 'Answers.', shared: true });
  let end = () => {};
  p.condition('ci', async () => {
    await new Promise<void>((resolve) => void (end = resolve));
    return undefined;
  });
  const { api, tell, serve, stop, says } = await shared(p);
  api.state.runs.set('a', runOf('a', { steps: [waits('ci')] }));
  tell('mill', 'press');
  let over = false;
  const served = serve().then(() => (over = true));
  await until(() => api.seen.length > 0 && api.watching('runs', 'press'));
  await says(1, 'mill', 'press');
  stop();
  await until(() => !api.watching('runs', 'press'));
  assert.equal(over, false);
  end();
  await served;
});
