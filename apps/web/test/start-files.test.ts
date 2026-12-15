/**
 * The files a start hands its run, uploaded one after another before the start names them (`files.uploaded`, src/lib/api/objects.ts): a
 * file an earlier press uploaded is named by its id and not sent again, the first refusal stops the loop and names its file, and a start
 * refused for a file the api keeps no more forgets that file's id (`files.unkept`), so the next press uploads it again. The api's answers
 * are stubbed on the fetch the objects' client calls.
 */
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { ReadRefusal, WriteRefusal } from '../src/lib/api/read.ts';
import { files, runs } from '../src/lib/api/objects.ts';
import { apiAnswers } from './network.ts';
import { refusal as statusOf } from '../.storybook/fixtures/refusal';

/** An upload's answer: the file kept under `id`. */
const kept = (id: string, name: string) => ({
  id,
  name,
  mediaType: 'image/png',
  size: 1,
  digest: 'sha256:2d711642b726b04401627ca9fbac32f5c8530fb1903cc4db02258717921a4881',
  createdAt: '2026-11-16T10:00:00.000Z',
});

/**
 * Every request answered in turn by `answers`, each a status and a body, for the length of the test: the paths asked, in order.
 * @param t The test, whose end puts the fetch back.
 * @param answers What each request is answered, in order.
 */
function answering(t: { onTestFinished: (fn: () => void) => void }, answers: Array<[number, unknown]>) {
  const asked: string[] = [];
  apiAnswers(async (url: string | URL | Request) => {
    asked.push(String(url));
    const [status, body] = answers[asked.length - 1] ?? [500, statusOf(500, 'no answer stubbed')];
    return new Response(JSON.stringify(body), { status });
  });
  return asked;
}

const UPLOAD = '/api/namespaces/default/files';

test('a file already sent is named by its id and not uploaded again, and the first refused stops the loop naming its file', async (t) => {
  const first = new File(['a'], 'first.png');
  const second = new File(['b'], 'second.png');
  const third = new File(['c'], 'third.png');
  const asked = answering(t, [[413, statusOf(413, 'past the limit')]]);
  const sent = new Map([[first, 'file_0123456789abcdef0123456789abcdef']]);
  const told: number[] = [];
  const refused = await files.uploaded('default', { listed: [first, second, third], sent, onSent: (n) => told.push(n) }).then(
    () => assert.fail('the upload was refused'),
    (error: unknown) => error,
  );
  assert.deepEqual(
    asked.map((url) => new URL(url, 'http://board').pathname),
    [UPLOAD],
    'one upload: the second file, not the first again, nor the third',
  );
  assert.ok(refused instanceof WriteRefusal);
  assert.deepEqual([refused.status, refused.reason], [413, 'RequestEntityTooLarge']);
  assert.deepEqual(told, [1], 'the first counted as sent, from its id');
  assert.deepEqual([...sent.keys()], [first], 'nothing set for the refused file');
});

test("a file's bytes refused are a ReadRefusal of the api's status and Status reason, and one answered with no Status has none", async (t) => {
  answering(t, [[404, statusOf(404, 'no such file')]]);
  const refused = await files.bytes('default', 'file_1').then(
    () => assert.fail('the read was refused'),
    (error: unknown) => error,
  );
  assert.ok(refused instanceof ReadRefusal);
  assert.deepEqual([refused.status, refused.reason], [404, 'NotFound']);
  answering(t, [[502, 'Bad Gateway']]);
  const gateway = await files.bytes('default', 'file_1').then(
    () => assert.fail('the read was refused'),
    (error: unknown) => error,
  );
  assert.ok(gateway instanceof ReadRefusal);
  assert.deepEqual([gateway.status, gateway.reason], [502, null]);
});

test("a start refused with a FieldValueNotFound cause at an input's file forgets that file by the cause alone, and the next press uploads it again", async (t) => {
  const stale = 'file_00000000000000000000000000000001';
  const still = 'file_00000000000000000000000000000002';
  const gone = new File(['a'], 'gone.png');
  const other = new File(['b'], 'other.png');
  const sent = new Map([
    [gone, stale],
    [other, still],
  ]);
  const listed = [other, gone];
  const notKept = (field: string, reason: 'FieldValueNotFound' | 'FieldValueInvalid' = 'FieldValueNotFound') => [{ reason, field }];
  assert.deepEqual(files.unkept(listed, sent, new WriteRefusal(`a refusal naming ${stale}`, 422)), [], 'the id in the words is not read');
  assert.deepEqual(files.unkept(listed, sent, new WriteRefusal('x', 422, notKept('payload.inputs.1.file', 'FieldValueInvalid'))), []);
  assert.deepEqual(files.unkept(listed, sent, new WriteRefusal('x', 422, notKept('payload.brief'))), []);
  assert.deepEqual(files.unkept(listed, sent, new Error(stale)), [], 'what is no refusal of the api forgets nothing');
  assert.equal(sent.size, 2);

  const refusal = new WriteRefusal('A file of the start is not kept.', 422, notKept('payload.inputs.1.file'));
  assert.deepEqual(files.unkept(listed, sent, refusal), [gone]);
  assert.deepEqual([...sent.values()], [still], 'the file still kept keeps its id');

  const fresh = 'file_00000000000000000000000000000003';
  const asked = answering(t, [[200, kept(fresh, 'gone.png')]]);
  const inputs = await files.uploaded('default', { listed: [gone, other], sent });
  assert.equal(asked.length, 1, 'only the forgotten file is uploaded again');
  assert.deepEqual(inputs, [
    { name: 'gone.png', file: fresh },
    { name: 'other.png', file: still },
  ]);
  assert.equal(sent.get(gone), fresh);
});

test('a start refused with causes is a WriteRefusal holding them', async (t) => {
  const cause = { reason: 'FieldValueNotFound', field: 'payload.inputs.0.file' } as const;
  answering(t, [[422, statusOf(422, 'not kept', { causes: [cause] })]]);
  const refused = await runs
    .create('default', { workflow: 'dev', brief: 'x', inputs: [{ file: 'file_00000000000000000000000000000001' }] }, 'may')
    .then(
      () => assert.fail('the start was refused'),
      (error: unknown) => error,
    );
  assert.ok(refused instanceof WriteRefusal);
  assert.deepEqual(refused.causes, [cause]);
});
