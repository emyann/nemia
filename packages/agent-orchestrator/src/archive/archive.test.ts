/**
 * A template's archive as bytes: what `packArchive` writes unpacks to the same files, the same bytes from the same files in any order,
 * and every entry `unpackArchive` refuses refused by name, each with a tar built by hand that breaks one rule.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { gunzipSync, gzipSync } from 'node:zlib';
import { rawTar, type Entry } from '../../test/tar.ts';
import { ARCHIVE_LIMIT, contentDigest, packArchive, unpackArchive } from './archive.ts';

/** A file of a tree. */
const file = (path: string, text: string | Uint8Array, mode = 0o644) => ({
  path,
  mode,
  bytes: typeof text === 'string' ? Buffer.from(text) : text,
});

/**
 * Whether a refusal's `details` are the served object `about` and exactly the causes `reasons` (a reason and the key it is about), the
 * words of each left out.
 * @param err The refusal.
 * @param about The kind, and name where it has one, of the object the refusal is about.
 * @param reasons Each cause: its reason, and its field where it has one.
 */
function deepEqualCauses(
  err: { details?: unknown },
  about: { kind: string; name?: string },
  reasons: { reason: string; field?: string }[],
) {
  const { causes = [], ...rest } = (err.details ?? {}) as { causes?: { reason: string; field?: string; message?: string }[] };
  assert.deepEqual(rest, about);
  assert.deepEqual(
    causes.map(({ reason, field }) => ({ reason, ...(field === undefined ? {} : { field }) })),
    reasons,
  );
  return true;
}

/** The causes `unpackArchive` refuses `entries` with, as a gzipped tar, each its reason and field; fails where they are not refused. */
function refusal(entries: Entry[]) {
  try {
    unpackArchive(gzipSync(rawTar(entries)));
  } catch (err) {
    assert.equal((err as { _tag?: string })._tag, 'Invalid');
    const { causes } = (err as { details: { causes: { reason: string; field?: string }[] } }).details;
    return causes.map(({ reason, field }) => ({ reason, field }));
  }
  assert.fail('the archive was not refused');
}

/** A manifest, so a tree holds one. */
const MANIFEST: Entry = { name: 't/nemia.yaml', body: 'kind: FactoryTemplate\n' };

const ALL_BYTES = Uint8Array.from({ length: 256 }, (_, i) => i);
const LONG = `skills/${'a'.repeat(60)}/scripts/${'b'.repeat(60)}/${'c'.repeat(40)}.sh`;

test('what packArchive writes unpacks to the same name, paths, modes and bytes: a script, all 256 bytes, an empty file, UTF-8 and a long path', () => {
  const files = [
    file('nemia.yaml', 'kind: FactoryTemplate\n'),
    file('skills/x/scripts/run.sh', '#!/bin/sh\n', 0o755),
    file('skills/x/data.bin', ALL_BYTES),
    file('skills/x/empty.md', ''),
    file('skills/x/résumé-ü.md', 'é\n'),
    file(LONG, 'long\n', 0o700),
  ];
  assert.ok(Buffer.byteLength(`team/${LONG}`) > 100, 'the long path needs ustar prefix');
  const { archive, digest } = packArchive('team', files);
  const back = unpackArchive(archive);
  assert.equal(back.name, 'team');
  assert.equal(back.digest, digest);
  const sorted = [...files].sort((a, b) => (a.path < b.path ? -1 : 1));
  assert.deepEqual(
    back.files.map((f) => [f.path, f.mode, Buffer.from(f.bytes).toString('hex')]),
    sorted.map((f) => [f.path, f.mode, Buffer.from(f.bytes).toString('hex')]),
  );
});

test('the same files in any order pack to the same bytes, and the digest is the sha256 of the tar inside', () => {
  const files = [file('nemia.yaml', 'a'), file('agents/x/agent.yaml', 'b'), file('NEMIA.md', 'c'), file('workflows/w/s.md', 'd')];
  const once = packArchive('team', files);
  const shuffled = packArchive('team', [files[2], files[0], files[3], files[1]]);
  assert.deepEqual(shuffled.archive, once.archive);
  assert.equal(shuffled.digest, once.digest);
  assert.equal(once.digest, `sha256:${createHash('sha256').update(gunzipSync(once.archive)).digest('hex')}`);
  assert.equal(contentDigest('team', files), once.digest);
  assert.notEqual(contentDigest('team', [...files.slice(1), file('nemia.yaml', 'A')]), once.digest);
});

test('entries are sorted by code unit, never by locale: B.md before a.md', () => {
  const tar = gunzipSync(packArchive('team', [file('a.md', 'a'), file('B.md', 'b')]).archive);
  assert.equal(tar.subarray(0, 100).toString('utf8').replace(/\0+$/, ''), 'team/B.md');
  assert.equal(tar.subarray(1024, 1124).toString('utf8').replace(/\0+$/, ''), 'team/a.md');
});

describe('what an archive refuses, at pack and at unpack, each entry by name', () => {
  test('a path no ustar header holds is refused at pack, by name', () => {
    const long = `skills/${'x'.repeat(101)}`;
    assert.throws(
      () => packArchive('team', [file('nemia.yaml', 'a'), file(long, 'b')]),
      (err: Error & { _tag?: string; details?: unknown }) =>
        err._tag === 'Invalid' &&
        deepEqualCauses(err, { kind: 'Template', name: 'team' }, [{ reason: 'FieldValueInvalid', field: `files[${long}]` }]),
    );
  });
  test('a tar over the limit is refused at pack, naming it', () => {
    assert.throws(
      () => packArchive('team', [file('nemia.yaml', 'x'.repeat(4096))], 1024),
      (err: Error & { _tag?: string; details?: unknown }) =>
        err._tag === 'Invalid' && deepEqualCauses(err, { kind: 'Template', name: 'team' }, [{ reason: 'ArchiveTooLarge' }]),
    );
  });
  test('a path that climbs out of the folder is refused by name', () => {
    assert.deepEqual(refusal([MANIFEST, { name: 't/../escape', body: 'x' }]), [
      { reason: 'FieldValueInvalid', field: 'files[t/../escape]' },
    ]);
  });
  test('an absolute path is refused by name', () => {
    assert.deepEqual(refusal([MANIFEST, { name: '/etc/passwd', body: 'x' }]), [
      { reason: 'FieldValueInvalid', field: 'files[/etc/passwd]' },
    ]);
  });
  test('a backslash and an empty part are refused by name', () => {
    assert.deepEqual(refusal([MANIFEST, { name: 't\\..\\x', body: 'x' }]), [{ reason: 'FieldValueInvalid', field: 'files[t\\..\\x]' }]);
    assert.deepEqual(refusal([MANIFEST, { name: 't//x', body: 'x' }]), [{ reason: 'FieldValueInvalid', field: 'files[t//x]' }]);
    assert.deepEqual(refusal([MANIFEST, { name: 't/./x', body: 'x' }]), [{ reason: 'FieldValueInvalid', field: 'files[t/./x]' }]);
  });
  test('a second top folder is refused, naming both', () => {
    assert.deepEqual(refusal([MANIFEST, { name: 'other/x', body: 'x' }]), [{ reason: 'FieldValueInvalid', field: 'files[other, t]' }]);
  });
  test('a top folder that is no name is refused', () => {
    assert.deepEqual(refusal([{ name: 'T x/nemia.yaml', body: 'x' }]), [{ reason: 'FieldValueInvalid', field: 'files[T x]' }]);
    assert.deepEqual(refusal([{ name: '../nemia.yaml', body: 'x' }]), [{ reason: 'FieldValueInvalid', field: 'files[../nemia.yaml]' }]);
  });
  test('a file beside the folder, not in it, is refused', () => {
    assert.deepEqual(refusal([{ name: 'nemia.yaml', body: 'x' }]), [{ reason: 'FieldValueInvalid', field: 'files[nemia.yaml]' }]);
  });
  test('a symbolic link, a hard link, a device, a pax header and a GNU long name are each refused by type', () => {
    for (const type of ['2', '1', '3', '6', 'x', 'g', 'L', 'K'])
      assert.deepEqual(refusal([MANIFEST, { name: 't/odd', type }]), [{ reason: 'FieldValueNotSupported', field: 'files[t/odd]' }], type);
  });
  test('a path given twice, and a file another entry stands under, are refused by name', () => {
    assert.deepEqual(refusal([MANIFEST, MANIFEST]), [{ reason: 'FieldValueDuplicate', field: 'files[t/nemia.yaml]' }]);
    assert.deepEqual(refusal([MANIFEST, { name: 't/a', body: 'x' }, { name: 't/a/b', body: 'y' }]), [
      { reason: 'FieldValueInvalid', field: 'files[t/a]' },
    ]);
    assert.deepEqual(refusal([MANIFEST, { name: 't/a/', type: '5' }, { name: 't/a', body: 'x' }]), [
      { reason: 'FieldValueDuplicate', field: 'files[t/a]' },
    ]);
  });
  test('a bad checksum, a body cut short and bytes that are no gzip are refused', () => {
    assert.deepEqual(refusal([{ ...MANIFEST, checksum: 1 }]), [{ reason: 'FieldValueInvalid', field: 'files[the block at byte 0]' }]);
    const cut = rawTar([MANIFEST, { name: 't/big', body: 'x'.repeat(2000) }], 512 * 4);
    assert.throws(
      () => unpackArchive(gzipSync(cut)),
      (err: { details?: { causes?: { reason: string; field?: string }[] } }) =>
        err.details?.causes?.[0]?.field === 'files[t/big]' && err.details.causes[0].reason === 'FieldValueInvalid',
    );
    assert.throws(
      () => unpackArchive(Buffer.from('not an archive'), ARCHIVE_LIMIT, 'x.tgz'),
      (err: Error & { _tag?: string; details?: unknown }) =>
        err._tag === 'Invalid' && deepEqualCauses(err, { kind: 'Template' }, [{ reason: 'NotAnArchive' }]),
    );
  });
  test('a tar larger than the limit is refused, naming the limit', () => {
    const tar = rawTar([MANIFEST, { name: 't/big', body: 'x'.repeat(3000) }]);
    assert.ok(tar.length >= 4096);
    assert.throws(
      () => unpackArchive(gzipSync(tar), 1024),
      (err: Error & { _tag?: string; details?: unknown }) =>
        err._tag === 'Invalid' && deepEqualCauses(err, { kind: 'Template' }, [{ reason: 'ArchiveTooLarge' }]),
    );
    assert.equal(unpackArchive(gzipSync(tar), tar.length).files.length, 2);
  });
  test('every refused entry is said at once', () => {
    assert.deepEqual(
      refusal([MANIFEST, { name: 't/../a', body: 'x' }, { name: 't/l', type: '2' }, { name: '/b', body: 'y' }]).map((c) => c.field),
      ['files[t/../a]', 'files[t/l]', 'files[/b]'],
    );
  });
});

test('a mode is kept to its permission bits: 0o4755 comes back 0o755', () => {
  assert.deepEqual(
    unpackArchive(packArchive('team', [file('run.sh', '', 0o4755)]).archive).files.map((f) => f.mode),
    [0o755],
  );
  assert.deepEqual(
    unpackArchive(gzipSync(rawTar([{ name: 't/run.sh', mode: 0o4755 }]))).files.map((f) => f.mode),
    [0o755],
  );
});

test("GNU tar's magic and its folder entries are read", () => {
  const gnu = 'ustar  \u0000';
  const back = unpackArchive(
    gzipSync(
      rawTar([
        { name: 't/', type: '5', magic: gnu },
        { ...MANIFEST, magic: gnu },
      ]),
    ),
  );
  assert.equal(back.name, 't');
  assert.deepEqual(
    back.files.map((f) => f.path),
    ['nemia.yaml'],
  );
  assert.deepEqual(refusal([{ ...MANIFEST, magic: 'nope\u0000\u0000\u0000\u0000' }]), [
    { reason: 'FieldValueInvalid', field: 'files[the block at byte 0]' },
  ]);
});
