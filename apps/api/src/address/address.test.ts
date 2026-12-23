/**
 * The address a request reached the api by (`reachedAt`), which an upload link is made under: a proxy's where it forwards one that reads,
 * the request's own url's else. A table: the forwarded scheme and host, and the origin read.
 */
import '../../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { reachedAt } from './address.ts';

const OWN = 'http://127.0.0.1:8787/mcp?x=1';

const ROWS: readonly (readonly [proto: string | undefined, host: string | undefined, origin: string])[] = [
  [undefined, undefined, 'http://127.0.0.1:8787'],
  ['https', 'nemia.example', 'https://nemia.example'],
  ['https, http', 'nemia.example:8443, inner:80', 'https://nemia.example:8443'],
  ['HTTPS', '[fd7a::1]:8787', 'https://[fd7a::1]:8787'],
  [undefined, 'nemia.example', 'http://nemia.example'],
  ['https', undefined, 'https://127.0.0.1:8787'],
  ['javascript', 'nemia.example', 'http://nemia.example'],
  ['https', 'user@evil.example/x', 'https://127.0.0.1:8787'],
  ['', '', 'http://127.0.0.1:8787'],
];

for (const [proto, host, origin] of ROWS)
  test(`${proto ?? 'no scheme'} and ${host ?? 'no host'} forwarded read as ${origin}`, () => {
    assert.equal(reachedAt(proto, host, OWN), origin);
  });
