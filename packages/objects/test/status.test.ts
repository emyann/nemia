import assert from 'node:assert';
import { describe, it } from 'vitest';
import { Schema } from 'effect';
import {
  BadRequest,
  Conflict,
  Forbidden,
  Gone,
  InternalError,
  Invalid,
  NotFound,
  ReadFailed,
  RequestEntityTooLarge,
  Status,
  Unauthorized,
  NotAcceptable,
  UnsupportedMediaType,
  Unjudged,
  WriteFailed,
} from '../src/door-api.ts';
import { CAUSE_CODES, STATUS_REASONS } from '../src/door-words.ts';

const classes = [
  [BadRequest, 400, 'BadRequest'],
  [Unauthorized, 401, 'Unauthorized'],
  [Forbidden, 403, 'Forbidden'],
  [NotFound, 404, 'NotFound'],
  [Conflict, 409, 'Conflict'],
  [Gone, 410, 'Gone'],
  [RequestEntityTooLarge, 413, 'RequestEntityTooLarge'],
  [UnsupportedMediaType, 415, 'UnsupportedMediaType'],
  [NotAcceptable, 406, 'NotAcceptable'],
  [Invalid, 422, 'Invalid'],
  [InternalError, 500, 'InternalError'],
  [WriteFailed, 502, 'WriteFailed'],
  [ReadFailed, 502, 'ReadFailed'],
  [Unjudged, 502, 'Unjudged'],
] as const;

const body = (code: number, reason: string, more: object = {}) => ({
  kind: 'Status',
  apiVersion: 'nemia/v1',
  status: 'Failure',
  code,
  reason,
  message: 'Say what to do next.',
  ...more,
});

describe('a refusal is a Status', () => {
  for (const [cls, code, reason] of classes) {
    it(`${reason} decodes its own Status at ${code}`, () => {
      const decoded = Schema.decodeUnknownSync(cls as never)(body(code, reason));
      assert.strictEqual((decoded as { reason: string }).reason, reason);
      assert.strictEqual((decoded as { code: number }).code, code);
      assert.strictEqual(Schema.decodeUnknownSync(Status)(body(code, reason)).reason, reason);
    });
  }

  it('refuses a body with only an error', () => {
    assert.throws(() => Schema.decodeUnknownSync(NotFound)({ error: 'nothing' }));
    assert.throws(() => Schema.decodeUnknownSync(Status)({ error: 'nothing' }));
  });

  it('refuses a code that is not its class', () => {
    assert.throws(() => Schema.decodeUnknownSync(NotFound)(body(409, 'NotFound')));
    assert.throws(() => Schema.decodeUnknownSync(NotFound)(body(404, 'Conflict')));
  });

  it('refuses a cause outside CAUSE_CODES', () => {
    const causes = [{ reason: 'unknown-token' }];
    assert.throws(() => Schema.decodeUnknownSync(Unauthorized)(body(401, 'Unauthorized', { details: { causes } })));
    const ok = Schema.decodeUnknownSync(Unauthorized)(
      body(401, 'Unauthorized', { details: { causes: [{ reason: CAUSE_CODES[0], field: 'f' }], exposed: false } }),
    );
    assert.strictEqual(ok.details?.causes?.[0]?.field, 'f');
  });

  it('builds the whole Status from a message', () => {
    const made = Schema.encodeSync(NotFound)(new NotFound({ message: 'No such run.' }));
    assert.deepStrictEqual(made, body(404, 'NotFound', { message: 'No such run.' }));
  });

  it('lists no cause code twice', () => {
    assert.strictEqual(new Set(CAUSE_CODES).size, CAUSE_CODES.length);
    assert.strictEqual(new Set(STATUS_REASONS).size, STATUS_REASONS.length);
  });
});
