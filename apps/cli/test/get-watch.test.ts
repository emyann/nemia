/**
 * `nemia get <resource> -w` against a served store (`served.ts`): a change is printed as its frame arrives, in each output; a stream
 * that ends exits 3 naming the command to type again, a signal 128 and its number, and a watch that cannot be followed is refused,
 * exit 2; one that ends with an ERROR exits 3 and says its Status. Each test waits on the child's output and its exit,
 * never on a length of time.
 */
import { afterAll, test, type TestContext } from 'vitest';
import assert from 'node:assert/strict';
import http from 'node:http';
import type { AddressInfo } from 'node:net';
import path from 'node:path';
import { Schema } from 'effect';
import { API_VERSION, Status, WatchedObject } from 'objects';
import { servedStore, write } from './served.ts';

const store = await servedStore('nemia-cli-get-watch-', (root) => {
  write(path.join(root, 'inbox', 'cache-the-views.md'), '---\nlabels:\n  team: core\n---\nCache the views.\n');
  write(path.join(root, 'inbox', 'tidy-the-docs.md'), '---\nlabels:\n  team: docs\n---\nTidy the docs.\n');
  write(path.join(root, 'inbox', 'sweep-the-quay.md'), '---\nlabels:\n  team: quay\n---\nSweep the quay.\n');
});
afterAll(() => store.stop());

const relabel = async (team: string) => {
  const labelled = await store.nemia(['label', 'cards', 'tidy-the-docs', `team=${team}`, '--overwrite']);
  assert.equal(labelled.code, 0, labelled.err);
};

test('-o name prints the first listing, then a change as it is written', async () => {
  const watch = store.following(['get', 'cards', '-w', '-o', 'name']);
  await watch.seen(/cards\/cache-the-views/);
  await watch.seen(/cards\/tidy-the-docs/);
  await relabel('web');
  await watch.seen(/cards\/tidy-the-docs/, 2);
  watch.stop('SIGTERM');
  assert.equal((await watch.ended).code, 143);
});

test('-o json prints the changed object, and with --output-watch-events its type beside it', async () => {
  const plain = store.following(['get', 'cards', '-w', '-o', 'json']);
  const events = store.following(['get', 'cards', '-w', '-o', 'json', '--output-watch-events']);
  await plain.seen(/"kind": "Card"/);
  await events.seen(/"type": "ADDED"/, 2);
  await relabel('ops');
  await events.seen(/"type": "MODIFIED"/);
  await events.seen(/"team": "ops"/);
  await plain.seen(/"team": "ops"/);
  events.stop('SIGTERM');
  plain.stop('SIGTERM');
  const [done, other] = await Promise.all([events.ended, plain.ended]);
  assert.equal(done.code, 143);
  assert.equal(other.code, 143);
  assert.match(done.out, /"type": "MODIFIED"/);
  assert.doesNotMatch(other.out, /"type": "MODIFIED"/);
  assert.match(other.out, /^\{\n  "apiVersion"/m);
});

test('the table prints its header once, a row each, and a changed card as one more line', async () => {
  const watch = store.following(['get', 'cards', '-w']);
  await watch.seen(/^tidy-the-docs /m);
  await relabel('table');
  await watch.seen(/^tidy-the-docs /m, 2);
  watch.stop('SIGTERM');
  const done = await watch.ended;
  assert.equal(done.out.match(/^NAME /gm)?.length, 1);
});

test('the table prints a removed card as the row last had of it, and a changed one as its new row', async () => {
  const watch = store.following(['get', 'cards', '-w', '-L', 'team', '-l', 'team in (quay, pier)']);
  await watch.seen(/^sweep-the-quay .* quay$/m);
  const moved = await store.nemia(['label', 'cards', 'sweep-the-quay', 'team=pier', '--overwrite']);
  assert.equal(moved.code, 0, moved.err);
  await watch.seen(/^sweep-the-quay .* pier$/m);
  const gone = await store.nemia(['delete', 'cards', 'sweep-the-quay']);
  assert.equal(gone.code, 0, gone.err);
  await watch.seen(/^sweep-the-quay .* pier$/m, 2);
  watch.stop('SIGTERM');
  const done = await watch.ended;
  assert.equal(done.out.match(/^NAME /gm)?.length, 1, 'one header for the watch');
});

test('across every namespace, a row printed after the first table keeps its NAMESPACE cell', async () => {
  const watch = store.following(['get', 'cards', '-A', '-w']);
  await watch.seen(/^NAMESPACE +NAME /m);
  await watch.seen(/^default +tidy-the-docs /m);
  await relabel('everywhere');
  await watch.seen(/^default +tidy-the-docs /m, 2);
  watch.stop('SIGTERM');
  await watch.ended;
});

test('a watch of an empty list prints the header with its first row', async () => {
  const watch = store.following(['get', 'cards', '-w', '-l', 'team=nobody-yet']);
  const names = store.following(['get', 'cards', '-w', '-o', 'name', '-l', 'team=nobody-yet']);
  await relabel('nobody-yet');
  await names.seen(/cards\/tidy-the-docs/);
  await watch.seen(/^NAME .*\ntidy-the-docs /m);
  watch.stop('SIGTERM');
  names.stop('SIGTERM');
  await names.ended;
  assert.equal((await watch.ended).out.match(/^NAME /gm)?.length, 1);
});

test('a refused watch exits 2 and names a command', async () => {
  for (const argv of [
    ['get', 'cards', 'tidy-the-docs', '-w'],
    ['get', 'cards', '--output-watch-events'],
    ['get', 'cards', '-w', '--limit', '5'],
    ['get', 'cards', '-w', '-l', 'bad selector!!'],
  ]) {
    const refused = await store.nemia(argv);
    assert.equal(refused.code, 2, `${argv.join(' ')}: ${refused.err}`);
    if (!argv.includes('bad selector!!')) assert.match(refused.err, /nemia /);
  }
});

test('a stream that ends exits 3, naming the command to type again', async () => {
  const mine = await servedStore('nemia-cli-get-watch-end-', () => undefined);
  const watch = mine.following(['get', 'cards', '-w', '-o', 'name']);
  await mine.nemia(['inbox', 'add', 'Sweep the quay']);
  await watch.seen(/cards\//);
  await mine.stop();
  const done = await watch.ended;
  assert.equal(done.code, 3);
  assert.match(done.err, /nemia get cards -w -o name/);
});

const sent = WatchedObject.make({
  apiVersion: API_VERSION,
  kind: 'Card',
  metadata: { name: 'c-1', namespace: 'default', creationTimestamp: '2026-11-05T10:00:00.000Z', resourceVersion: '7' },
});

/** A Status of `code` and `reason`, its cause AnswerTooLong. */
const failure = (code: number, reason: Status['reason']) =>
  new Status({
    kind: 'Status',
    apiVersion: API_VERSION,
    status: 'Failure',
    code,
    reason,
    message: 'the watch met it',
    details: { causes: [{ reason: 'AnswerTooLong' }] },
  });

/**
 * A store whose api is reached through a front of the test's own, which hands every request on but a watch: that it answers with one
 * chunk, a Card ADDED and an ERROR of `status`, and ends.
 */
async function failingStore(t: TestContext, status: Status) {
  const mine = await servedStore('nemia-cli-get-watch-error-', () => undefined);
  const front = http.createServer(async (req, res) => {
    const asked = new URL(req.url ?? '/', mine.url);
    if (asked.searchParams.get('watch') === 'true') {
      const events = [
        { type: 'ADDED', object: sent },
        { type: 'ERROR', object: status },
      ];
      res.writeHead(200, { 'content-type': 'text/event-stream' });
      return void res.end(events.map((event) => `data: ${JSON.stringify(event)}\n\n`).join(''));
    }
    const answer = await fetch(asked, { headers: { authorization: req.headers.authorization ?? '', accept: req.headers.accept ?? '*/*' } });
    res.writeHead(answer.status, { 'content-type': answer.headers.get('content-type') ?? '' }).end(await answer.text());
  });
  await new Promise<void>((resolve) => front.listen(0, '127.0.0.1', resolve));
  t.onTestFinished(async () => {
    front.closeAllConnections();
    front.close();
    await mine.stop();
  });
  write(path.join(mine.root, 'daemon.json'), JSON.stringify({ url: `http://127.0.0.1:${(front.address() as AddressInfo).port}` }));
  return mine;
}

test('a watch that ends with an ERROR prints what came before it, then exits 3 with its reason and cause on stderr', async (t) => {
  const mine = await failingStore(t, failure(422, 'Invalid'));
  const done = await mine.nemia(['get', 'cards', '-w', '-o', 'name']);
  assert.equal(done.code, 3, done.err);
  assert.equal(done.out, 'cards/c-1\n');
  assert.match(done.err, /\(Invalid\)/);
  assert.match(done.err, /AnswerTooLong/);
  assert.doesNotMatch(done.err, /nemia get cards/, 'a watch refused again as it is names no command to type again');
});

test('an ERROR of 500 names the command that follows the list again', async (t) => {
  const mine = await failingStore(t, failure(500, 'InternalError'));
  const done = await mine.nemia(['get', 'cards', '-w', '-o', 'name']);
  assert.equal(done.code, 3, done.err);
  assert.match(done.err, /nemia get cards -w -o name/);
});

test('with -o json the ERROR is its Status whole on stderr, and no event of it reaches stdout', async (t) => {
  const status = failure(410, 'Gone');
  const mine = await failingStore(t, status);
  const done = await mine.nemia(['get', 'cards', '-w', '-o', 'json', '--output-watch-events']);
  assert.equal(done.code, 3, done.err);
  assert.deepEqual(JSON.parse(done.out), { type: 'ADDED', object: sent });
  assert.deepEqual(Schema.decodeUnknownSync(Schema.fromJsonString(Status))(done.err), status);
});

test('a runs watch sends --field-selector to the api, which refuses at the watch a term it does not read', async () => {
  const wrong = await store.nemia(['get', 'runs', '-A', '--field-selector', 'status.nope=1', '-w', '-o', 'name']);
  assert.notEqual(wrong.code, 0, 'the api refuses a term it does not read at the watch, so it was sent');
  assert.match(wrong.err, /fieldSelector/, "the refusal is the api's, which read the selector");
});
