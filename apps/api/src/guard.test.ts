/**
 * The guard on every write, read as the pure function it is (`writeRefused`): the spellings of a name and of a media type its two
 * patterns take and refuse (`loopback`, `saysJson`), which the contract (`apps/api/contracts/write-guard.contract.ts`) declares and does
 * not read, and which hosts name a store's served names (`servedAt`), which the middleware hands the contract as `served`. Which refusal
 * a request meets, and in what order, is the contract's, proved.
 * The middleware that applies it to every write is held by `test/guarded.test.ts`, over every endpoint of the `Api`.
 */
import '../test/harness.ts';
import { beforeAll, describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { servedNamesOf } from 'agent-orchestrator';
import { servedAt } from './address/address.ts';
import { writeRefused } from './guard.ts';

/** `writeRefused` of a POST from `host`, `site` and `type` that presents no token, no cookie, no upload link and no script's header. */
const refused = (host: string | undefined, site: string | undefined, type: string | undefined) =>
  writeRefused({
    method: 'POST',
    host,
    site,
    contentType: type,
    bearer: false,
    cookie: false,
    served: false,
    scripted: false,
    link: false,
  });

describe('writeRefused: the spellings of a name and of a media type that its two patterns take and refuse', () => {
  test('a write the board sends is refused on none of the three: JSON, same-origin, and this machine under any of its names and ports', () => {
    for (const host of [undefined, 'localhost', 'localhost:8787', '127.0.0.1', '127.0.0.1:8787', '[::1]', '[::1]:8787', ' localhost '])
      assert.equal(refused(host, 'same-origin', 'application/json'), null, String(host));
    for (const type of ['application/json', 'application/json; charset=utf-8', 'Application/JSON', ' application/json '])
      assert.equal(refused('127.0.0.1:8787', 'same-origin', type), null, type);
  });
  test('REFUSED 403: a name that is not this machine — another site, a site whose name points here, a port of one, and an address of this machine on the network', () => {
    for (const host of [
      'evil.example',
      'evil.example:8787',
      'localhost.evil.example:8787',
      '172.23.196.168:8787',
      '127.0.0.1.evil.example',
    ])
      assert.equal(refused(host, 'same-origin', 'application/json'), 'host', host);
  });
  test("REFUSED 415: a body not sent as application/json — what a page's fetch sends, a form's, a multipart's, a near miss, and none at all", () => {
    for (const type of [
      'text/plain;charset=UTF-8',
      'application/x-www-form-urlencoded',
      'multipart/form-data; boundary=x',
      'application/jsonp',
      'application/json+x',
      undefined,
      '',
    ])
      assert.equal(refused('127.0.0.1:8787', 'same-origin', type), 'media', String(type));
  });
});

describe('servedAt: which hosts name a name an exposed store is served at', () => {
  let names!: readonly string[];
  beforeAll(() => {
    names = servedNamesOf(true, '100.64.0.7', ['nemia.taile26745.ts.net']);
  });
  test('a served name on any port, in any case, with a trailing dot or white space around it', () => {
    for (const host of [
      'nemia.taile26745.ts.net:8787',
      'nemia.taile26745.ts.net',
      'NEMIA.taile26745.TS.net:8787',
      'nemia.taile26745.ts.net.:8787',
      ' 100.64.0.7:8787 ',
    ])
      assert.equal(servedAt(host, names), true, host);
    assert.equal(servedAt('[fd7a:115c::1]:8787', ['[fd7a:115c::1]']), true);
  });
  test('a name beside a served one is none: a subdomain, a suffix, a site that ends in it, another address, the empty host', () => {
    for (const host of [
      'evil.nemia.taile26745.ts.net',
      'nemia.taile26745.ts.net.evil.example',
      'xnemia.taile26745.ts.net',
      '100.64.0.70:8787',
      '',
      ':8787',
    ])
      assert.equal(servedAt(host, names), false, host);
  });
});
