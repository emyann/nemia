/**
 * Where the api listens: the two helpers `bindOf` assumes (`asked`, `isAddress`), which `apps/api/contracts/bind.contract.ts` declares and
 * does not read, held here at the values an operator types (`bindOf` itself is proved); the refusal it is thrown as (`hostOf`: exit 2,
 * naming the variable to set); and the address the lease records for a bind (`leaseHostOf`), which a client of the store reaches.
 */
import '../test/harness.ts';
import { test } from 'vitest';
import assert from 'node:assert/strict';
import { asked, isAddress } from './address/address.ts';
import { acknowledgedHost, hostOf, leaseHostOf } from './port.ts';

test('asked: unset or blank is empty, and a value is left without the white space around it', () => {
  assert.equal(asked(undefined), '');
  assert.equal(asked('  '), '');
  assert.equal(asked(' 100.64.0.1 '), '100.64.0.1');
  assert.equal(asked('\t::1\n'), '::1');
});

test('isAddress: an IP address of either family, and nothing else: a name, a port, a zone, a near miss', () => {
  for (const text of ['127.0.0.1', '100.64.0.1', '0.0.0.0', '::', '::1', 'fd7a:115c:a1e0::1', '::ffff:1.2.3.4'])
    assert.equal(isAddress(text), true, text);
  for (const text of [
    '',
    'nope',
    'localhost',
    '256.0.0.1',
    '01.0.0.1',
    '1.2.3',
    '[::1]',
    '127.0.0.1:8787',
    ':::',
    '1::2::3',
    'fe80::1%eth0',
    '::1]:80/[::1',
  ])
    assert.equal(isAddress(text), false, text);
});

test('REFUSED exit 2: a bind beyond the loopback on a store not marked exposed names WF_EXPOSED=1, one not an address names NEMIA_BIND', () => {
  const refusal = (value: string, exposed: boolean) => {
    try {
      hostOf(value, exposed);
    } catch (err) {
      return err as Error & { exitCode?: number };
    }
    assert.fail(`${value} was bound`);
  };
  const unexposed = refusal('100.64.0.1', false);
  assert.equal(unexposed.exitCode, 2);
  assert.match(unexposed.message, /WF_EXPOSED=1/);
  assert.match(unexposed.message, /NEMIA_BIND/);
  const notAnAddress = refusal('nope', true);
  assert.equal(notAnAddress.exitCode, 2);
  assert.match(notAnAddress.message, /NEMIA_BIND/);
  assert.equal(hostOf('100.64.0.1', true), '100.64.0.1', 'bound where exposed');
  assert.equal(hostOf('127.0.0.1', false), '127.0.0.1', 'the loopback is bound where not exposed');
  assert.equal(hostOf('  ', false), '127.0.0.1', 'a blank bind is the loopback');
});

test('acknowledgedHost: a loopback, private or shared bind listens; a wildcard or public one only acknowledged, else refused exit 2', () => {
  for (const host of ['127.0.0.1', '::1', '10.0.0.4', '192.168.1.20', '100.64.0.1'])
    assert.equal(acknowledgedHost(host, false), host, `${host} listens unacknowledged`);
  for (const host of ['0.0.0.0', '::', '8.8.8.8']) {
    assert.equal(acknowledgedHost(host, true), host, `${host} listens acknowledged`);
    assert.throws(
      () => acknowledgedHost(host, false),
      (err: Error & { exitCode?: number }) => err.exitCode === 2,
      `${host} unacknowledged is refused with exit 2`,
    );
  }
});

test('leaseHostOf: a wildcard bind leases the loopback, an IPv6 address is bracketed, any other is itself', () => {
  assert.equal(`http://${leaseHostOf('0.0.0.0')}:8787`, 'http://127.0.0.1:8787');
  assert.equal(leaseHostOf('::'), '127.0.0.1');
  assert.equal(leaseHostOf('127.0.0.1'), '127.0.0.1');
  assert.equal(leaseHostOf('100.64.0.1'), '100.64.0.1');
  assert.equal(leaseHostOf('::1'), '[::1]');
  assert.equal(leaseHostOf('fd7a:115c:a1e0::1'), '[fd7a:115c:a1e0::1]');
});
