/**
 * What the contract `local-server` takes as given: how each part of a server written as a local one is read, and how the two folders are
 * put into its texts. Each row is a value and whether it reads.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { filledIn, localServerRefusal, localServerSeen } from './local.ts';

const PACKAGE = { registryType: 'npm', identifier: 'some-server', version: '1.2.3' };

/** A good local server with `part` in place of its own. */
const written = (part: Readonly<Record<string, unknown>>) => ({ type: 'stdio', package: PACKAGE, ...part });

/** Why the server with `part` in place is refused, or null. */
const refusalOf = (part: Readonly<Record<string, unknown>>) => localServerRefusal(localServerSeen(written(part)));

const PLACED = ['${WF_STEP_FILES}', '${WF_WORKSPACE}/x', '--out=${WF_STEP_FILES:-/tmp/out}', '${WF_WORKSPACE:-}', '$HOME', 'a $ b'];
const UNPLACED = [
  '${HOME}',
  '${}',
  '${WF_STEP_FILES',
  '${WF_STEP_FILES:-${HOME}}',
  '${WF_STEP_FILES:-a}${HOME}',
  '$${HOME}',
  '${WF_STEP_FILES-x}',
];

const ROWS: readonly [string, string, readonly unknown[], readonly unknown[], (value: unknown) => Readonly<Record<string, unknown>>][] = [
  [
    'an identifier',
    'BadIdentifier',
    ['some-server', '@scope/some-server', 'some.server_2'],
    [
      'pkg@1.0.0',
      '@scope/pkg@1.0.0',
      '../servers/x',
      'a/b',
      './x',
      '/abs',
      'https://e.example/x.tgz',
      'git+ssh://x',
      '',
      ' pkg',
      '--flag',
      '@scope/',
      7,
      undefined,
    ],
    (identifier) => ({ package: { ...PACKAGE, identifier } }),
  ],
  [
    'a version',
    'NotExact',
    ['1.2.3', '0.0.1', '1.2.3-beta.1', '1.2.3+build.5', '10.20.30-rc.1+exp.sha'],
    [
      'latest',
      '^1.2.0',
      '~1.2.0',
      '1.2',
      '1',
      'v1.2.3',
      '1.2.x',
      '>=1.2.3',
      ' 1.2.3',
      '1.2.3 ',
      '01.2.3',
      '1.2.3 || 2.0.0',
      '',
      1,
      undefined,
    ],
    (version) => ({ package: { ...PACKAGE, version } }),
  ],
  [
    'a registry',
    'UnknownRegistry',
    ['npm'],
    ['pypi', 'oci', 'NPM', undefined],
    (registryType) => ({ package: { ...PACKAGE, registryType } }),
  ],
  [
    'a command',
    'BadCommand',
    ['some-server', 'server.js', undefined],
    ['bin/x', '../servers/x', '..', '-x', 'a b', '', '/bin/sh', 7],
    (command) => ({ command }),
  ],
  ['arguments', 'BadValues', [[], ['--headless', ''], undefined], ['--headless', [1], [['a']], { a: 'b' }], (args) => ({ args })],
  [
    'an environment',
    'BadValues',
    [{}, { LOG_LEVEL: 'debug', _x1: '' }, undefined],
    [{ A: 1 }, { '': 'x' }, { 'A-B': 'x' }, { '1A': 'x' }, { 'A=B': 'x' }, ['A=b'], 'A=b'],
    (env) => ({ env }),
  ],
  ['a folder in an argument', 'UnknownPlaceholder', PLACED, UNPLACED, (text) => ({ args: ['--headless', text] })],
  ['a folder in an environment value', 'UnknownPlaceholder', PLACED, UNPLACED, (text) => ({ env: { DIR: text } })],
];

for (const [what, refusal, reads, refused, part] of ROWS)
  test(`${what} is read or refused as ${refusal}`, () => {
    for (const value of reads) assert.equal(refusalOf(part(value)), null, `${JSON.stringify(value)} reads`);
    for (const value of refused) assert.equal(refusalOf(part(value)), refusal, `${JSON.stringify(value)} is refused`);
  });

test("a part of a remote server on a local one is refused, and so is a remote one's transport", () => {
  for (const part of [{ url: 'https://e.example/mcp' }, { headers: {} }, { oauth: { clientId: 'x' } }, { type: 'http' }])
    assert.equal(refusalOf(part), 'RemotePart');
});

describe('the two folders put into a text', () => {
  const folders = { WF_STEP_FILES: '/files', WF_WORKSPACE: undefined };
  const FILLED = [
    ['--out=${WF_STEP_FILES}/a ${WF_STEP_FILES}', '--out=/files/a /files'],
    ['${WF_STEP_FILES:-/other}', '/files'],
    ['${WF_WORKSPACE:-/other}', '/other'],
    ['${WF_WORKSPACE}', ''],
    ['$HOME', '$HOME'],
  ] as const;
  for (const [text, filled] of FILLED) test(text, () => assert.equal(filledIn(text, folders), filled));
  test('a folder whose path reads as a replacement pattern is put in as it is', () => {
    assert.equal(filledIn('${WF_STEP_FILES}', { ...folders, WF_STEP_FILES: '/a$&b' }), '/a$&b');
  });
});
