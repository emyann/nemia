/**
 * How a form's boxes read the causes of the api's dry run (`draftCausesOf`): the outside value its contract
 * (contracts/view-check.contract.ts) takes as read, each cause about a key of this step or agent, or about anything else.
 */
import assert from 'node:assert/strict';
import { describe, test } from 'vitest';
import { draftCausesOf } from '../src/lib/viewCheck.ts';

const causeOf = (field?: string) => ({ reason: 'FieldValueInvalid' as const, ...(field === undefined ? {} : { field }), message: 'Said.' });

describe('draftCausesOf: whose refusal it is', () => {
  test.for([
    ['steps[plan].view', 'plan', 'view'],
    ['steps[plan].gateView', 'plan', 'gateView'],
    ['steps[plan].view', 'build', null],
    ['steps[plan]', 'plan', 'steps[plan]'],
    ['spec.description', 'plan', null],
    [undefined, 'plan', null],
    ['gateView', null, 'gateView'],
    ['steps[plan].view', null, null],
    [undefined, null, null],
  ] as const)('%s, on the form of %s, is about %s', ([field, step, key]) => {
    assert.deepEqual(draftCausesOf({ message: 'Refused.', causes: [causeOf(field)] }, step), [{ key, message: 'Said.' }]);
  });
  test('a refusal that names no cause is one of its whole message', () => {
    assert.deepEqual(draftCausesOf({ message: 'Refused.', causes: [] }, 'plan'), [{ key: null, message: 'Refused.' }]);
  });
});
