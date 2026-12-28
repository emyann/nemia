/**
 * The ways out of a refused make of a factory from a template, and of a refused takeover (`make-fixes.ts`), with those they share with an
 * upgrade given their calls: the lines each says, none for a hint, with none left out by the judge.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { RefusalRemedy } from 'objects';
import { addCall, adoptCall, leftoverFixes, otherTemplateFixes, strandedFixes, templatedFixes } from './make-fixes.ts';
import { previewFixes, settingFixes, templateFixes } from './upgrade-fixes.ts';

const ADD = { factory: 'mill', call: addCall('mill', 'team@alice') };
const TAKE = { factory: 'mill', call: adoptCall('mill', 'team') };
const REGION = [{ key: 'region', why: 'Unset', type: 'string' }] as const;

const TAKEN = 'nemia factory adopt mill --template team --dry-run';

/** The command lines of `remedies`, one list for each, none for a hint. */
const commands = (remedies: readonly RefusalRemedy[]) =>
  remedies.map((one) => ('hint' in one ? [] : [...one.acts.map(({ line }) => line), ...(one.again === undefined ? [] : [one.again.line])]));

const ROWS: Readonly<Record<string, readonly [readonly RefusalRemedy[], readonly (readonly string[])[]]>> = {
  'a make with no plan, or a stale one, is previewed': [previewFixes(ADD), [['nemia factory add mill --template team@alice --dry-run']]],
  'a takeover with no plan, or a stale one, is previewed': [previewFixes(TAKE), [[TAKEN]]],
  'a template given by its path is left to who gave it': [
    previewFixes({ factory: 'mill', call: adoptCall('mill', '/tmp/sent/team') }),
    [['nemia factory adopt mill --dry-run']],
  ],
  'a setting a make must give': [settingFixes(ADD, [], REGION), [["nemia factory add mill --template team@alice --set 'region=<value>'"]]],
  'a setting a takeover must give': [
    settingFixes(TAKE, [], REGION),
    [["nemia factory adopt mill --template team --set 'region=<value>' --dry-run"]],
  ],
  'a template that cannot make it': [otherTemplateFixes(ADD.call), [["nemia factory add mill --template '<template>'"], []]],
  'a template that cannot take it over': [
    otherTemplateFixes(TAKE.call),
    [["nemia factory adopt mill --template '<template>' --dry-run"], []],
  ],
  'a takeover that names no template': [
    templateFixes(adoptCall('mill', undefined)),
    [["nemia factory adopt mill --template '<template>' --dry-run"]],
  ],
  'a factory made from a template already': [templatedFixes('mill'), [["nemia factory upgrade mill --to '<x.y.z>' --dry-run"]]],
  'cards it would strand': [strandedFixes(TAKE, ['one', 'two'], []), [['nemia start one', 'nemia start two', TAKEN], []]],
  'a schedule it would strand': [strandedFixes(TAKE, [], ['nightly']), [['nemia delete schedules/nightly --namespace mill', TAKEN]]],
  'a card and a schedule': [
    strandedFixes(TAKE, ['one'], ['nightly']),
    [['nemia start one', TAKEN], [], ['nemia delete schedules/nightly --namespace mill', TAKEN]],
  ],
  'a folder left over': [leftoverFixes(), [[]]],
};

describe('the ways out of a refused make and a refused takeover, by what refused it', () => {
  test.each(Object.entries(ROWS))('%s', (_, [remedies, lines]) => {
    assert.deepEqual(commands(remedies), lines);
  });
});
