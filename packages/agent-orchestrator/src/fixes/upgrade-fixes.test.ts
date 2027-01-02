/**
 * The ways out of a refused upgrade, and of a refused choice for one of its conflicts (`upgrade-fixes.ts`), each builder on what it is
 * given: the lines it says, none for a hint, with none left out by the judge. That a changed argument keeps the others is proved
 * (`packages/objects/contracts/again-values.contract.ts`).
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import type { RefusalRemedy } from 'objects';
import {
  bindingFixes,
  changedFixes,
  chooseFixes,
  commandLineFixes,
  conflictFixes,
  downgradeFixes,
  fetchFixes,
  fileFixes,
  heldTwiceFixes,
  keptFixes,
  leftOutFixes,
  moveFixes,
  newNameFixes,
  otherVersionFixes,
  passFixes,
  personFixes,
  pickedFixes,
  plugFixes,
  previewFixes,
  renameFixes,
  replacedFixes,
  resolveCall,
  sameVersionFixes,
  sessionFixes,
  settingFixes,
  startFixes,
  type StuckAddOn,
  stuckFixes,
  takenNameFixes,
  templateFixes,
  undetachedFixes,
  unfiledFixes,
  unheldFixes,
  unlistedFixes,
  untemplatedFixes,
  upgradeCall,
  versionFixes,
  waitingFixes,
} from './upgrade-fixes.ts';

const ASKED = { factory: 'mill', call: upgradeCall('mill', { to: '2.0.0', sets: ['a=b'] }) };
const BARE = { factory: 'mill', call: upgradeCall('mill', {}) };
const CHOICE = { factory: 'mill', call: resolveCall('mill', { conflict: 'RULES.md', ours: true }) };
const GONE: StuckAddOn = { name: 'audit', source: '/srv/audit', from: '1.0.0', standing: 'Unread', detaches: true };

const UP = 'nemia factory upgrade mill --to 2.0.0';
const RESOLVE = 'nemia factory resolve mill RULES.md --ours';

/** The command lines of `remedies`, one list for each, none for a hint. */
const commands = (remedies: readonly RefusalRemedy[]) =>
  remedies.map((one) => ('hint' in one ? [] : [...one.acts.map(({ line }) => line), ...(one.again === undefined ? [] : [one.again.line])]));

const ROWS: Readonly<Record<string, readonly [readonly RefusalRemedy[], readonly (readonly string[])[]]>> = {
  'an add-on typed by its old name': [newNameFixes(ASKED.call, 'lantern', 'beacon'), [[`${UP} --add-on beacon --dry-run`]]],
  'an add-on held under two names': [heldTwiceFixes(ASKED, 'lantern'), [[`${UP} --detach lantern --dry-run`]]],
  'a binding of the store to edit first, in words': [
    bindingFixes(ASKED, [{ kind: 'RoleBinding', name: 'mine', namespace: 'mill', lines: ['- { kind: Program, name: beacon }'] }]),
    [[]],
  ],
  'one add-on to move, by its path': [moveFixes(ASKED, [{ source: '/srv/lint', block: false }]), [[`${UP} --add-on /srv/lint --dry-run`]]],
  'a block to move goes under its own flag': [
    moveFixes(ASKED, [
      { source: 'agent/writer@alice', block: true },
      { source: 'lint@alice', block: false },
      { source: 'proof', block: false },
    ]),
    [[`${UP} --add-on lint@alice --add-on proof --block agent/writer@alice --dry-run`]],
  ],
  'an add-on to move, a choice refused': [
    moveFixes(CHOICE, [{ source: '/srv/lint', block: false }]),
    [['nemia factory upgrade mill --add-on /srv/lint --dry-run']],
  ],
  'an add-on gone, held': [stuckFixes(ASKED, [GONE]), [[], [`${UP} --detach audit --dry-run`]]],
  'an add-on this call attaches is never detached': [stuckFixes(ASKED, [{ ...GONE, detaches: false }]), [[], []]],
  'two add-ons at fault are gone without one by one': [
    stuckFixes(ASKED, [GONE, { ...GONE, name: 'lint', standing: 'Changed' }]),
    [[], [`${UP} --detach audit --dry-run`], [], [`${UP} --detach lint --dry-run`]],
  ],
  'an add-on that does not fit': [
    stuckFixes(BARE, [{ ...GONE, standing: 'Unfit' }]),
    [[], ['nemia factory upgrade mill --detach audit --dry-run']],
  ],
  'an add-on the version declares': [pickedFixes(ASKED, ['proof']), [[`${UP} --detach proof --dry-run`]]],
  'a text to give': [
    settingFixes(ASKED, [], [{ key: 'region', why: 'Unset', type: 'string' }]),
    [[`${UP} --set 'region=<value>' --dry-run`]],
  ],
  'a number to give': [
    settingFixes(ASKED, [], [{ key: 'budget', why: 'Unset', type: 'number' }]),
    [[`${UP} --set 'budget=<number>' --dry-run`]],
  ],
  'a switch to choose': [
    settingFixes(ASKED, [], [{ key: 'gated', why: 'Unset', type: 'boolean' }]),
    [[`${UP} --set 'gated=<true|false>' --dry-run`]],
  ],
  'a setting nothing declares, and one with no name': [
    settingFixes(
      ASKED,
      ['colour=red', 'x'],
      [
        { key: 'colour', why: 'Undeclared', word: 'colour=red', declared: ['region'] },
        { key: '', why: 'Malformed', word: 'x' },
      ],
    ),
    [[], []],
  ],
  'a factory made from no template': [
    untemplatedFixes('mill'),
    [["nemia factory upgrade mill --add-on '<add-on>' --dry-run"], ["nemia factory adopt mill --template '<template>' --dry-run"]],
  ],
  'a pass to wait for': [passFixes(), [[]]],
  'a template to put back': [passFixes('/srv/team'), [[]]],
  'a template at another version': [otherVersionFixes(BARE, '2.0.0'), [[`${UP} --template '<template>' --dry-run`]]],
  "a catalog's template at another version": [
    otherVersionFixes(ASKED, '2.0.0', 'alice'),
    [['nemia catalogs update alice', `${UP} --dry-run`], [`${UP} --template '<template>' --dry-run`]],
  ],
  'no version named': [versionFixes(BARE), [["nemia factory upgrade mill --to '<x.y.z>' --dry-run"]]],
  'a version below': [downgradeFixes(ASKED), [[`${UP} --downgrade --dry-run`]]],
  'a template changed under its version': [sameVersionFixes(), [[]]],
  'a plan to preview': [previewFixes(ASKED), [[`${UP} --dry-run`]]],
  'an upgrade nobody filed is previewed, never filed': [unfiledFixes(CHOICE, '2.0.0'), [[`${UP} --dry-run`]]],
  'an upgrade nobody filed, at a version to say': [unfiledFixes(CHOICE), [["nemia factory upgrade mill --to '<x.y.z>' --dry-run"]]],
  'a name no workflow takes': [renameFixes('BadName'), [[]]],
  'a workflow an add-on finds by name': [plugFixes('proof', 'build'), [[]]],
  'files changed under a version': [changedFixes('lint', '/srv/lint', '1.0.0'), [[]]],
  'an add-on under a name the factory has': [replacedFixes(ASKED, 'lint', true), [[`${UP} --detach lint --dry-run`], []]],
  'an add-on under a name the same call gives': [replacedFixes(ASKED, 'lint', false), [[]]],
  'an add-on to detach that is not there': [undetachedFixes('lint'), [[]]],
  'a start nothing suggests': [startFixes(['nightly'], ['weekly']), [[]]],
  "what is a person's to file": [personFixes(), [[]]],
  'an act its user lacks the role of, in a factory': [
    keptFixes(['own-proposals'], 'kim', 'mill'),
    [[], ['nemia bind own-proposals kim --factory mill']],
  ],
  'an act its user lacks two roles of': [
    keptFixes(['own-proposals', 'wider-access'], 'kim', 'mill'),
    [[], ['nemia bind own-proposals kim --factory mill', 'nemia bind wider-access kim --factory mill']],
  ],
  'an act of the whole store': [keptFixes(['unvouched-code'], 'kim', null), [[], ['nemia bind unvouched-code kim --all-factories']]],
  'an act an agent lacks the role of': [keptFixes(['factory-instruction'], null, 'mill'), [[], []]],
  'a commit to fetch': [fetchFixes(), [[]]],
  'no such conflict': [conflictFixes(CHOICE, ['NEMIA.md', 'RULES.md']), [["nemia factory resolve mill '<NEMIA.md|RULES.md>' --ours"]]],
  'no conflict at all': [conflictFixes(CHOICE, []), []],
  'a proposal that waits': [
    waitingFixes(CHOICE, 'p-1'),
    [['nemia proposals approve p-1 --namespace mill'], ['nemia proposals decline p-1 --namespace mill', RESOLVE]],
  ],
  'a proposal that waits, both sides chosen': [
    waitingFixes({ factory: 'mill', call: resolveCall('mill', { conflict: 'RULES.md', both: true }) }, 'p-1'),
    [
      ['nemia proposals approve p-1 --namespace mill'],
      ['nemia proposals decline p-1 --namespace mill', 'nemia factory resolve mill RULES.md --both'],
    ],
  ],
  'choices to make again': [
    chooseFixes('mill', ['RULES.md'], ['ours', 'theirs', 'both', 'file']),
    [
      ["nemia factory resolve mill '<RULES.md>' --ours"],
      ["nemia factory resolve mill '<RULES.md>' --theirs"],
      ["nemia factory resolve mill '<RULES.md>' --both"],
      ["nemia factory resolve mill '<RULES.md>' --file '<file>'"],
    ],
  ],
  'hires that hold an agent': [
    chooseFixes('mill', ['a.md'], [], ['build/review', 'build/ship']),
    [['nemia delete hires/build.review --namespace mill', 'nemia delete hires/build.ship --namespace mill']],
  ],
  'a file that is not there': [
    fileFixes({ factory: 'mill', call: resolveCall('mill', { conflict: 'RULES.md', file: '/gone' }) }),
    [["nemia factory resolve mill RULES.md --file '<file>'"]],
  ],
  'a workflow of its own under the name': [
    takenNameFixes(BARE),
    [['nemia edit factories/mill', 'nemia factory upgrade mill --dry-run'], []],
  ],
  'an add-on left out': [leftOutFixes(), [[]]],
  'a session refused': [sessionFixes(), [[]]],
  'a choice for the command line': [commandLineFixes('mill'), [["nemia factory resolve mill '<conflict>' --file '<file>'"]]],
  'a package its catalog does not list': [
    unlistedFixes(BARE.call, 'alice'),
    [['nemia catalogs update alice', 'nemia factory upgrade mill --dry-run']],
  ],
  'a repository no catalog is of': [
    unheldFixes(BARE.call, 'https://example.com/a.git', []),
    [['nemia catalogs add https://example.com/a.git', 'nemia factory upgrade mill --dry-run']],
  ],
  'a block where a template is asked for': [templateFixes(BARE.call), [["nemia factory upgrade mill --template '<template>' --dry-run"]]],
  'a repository whose catalog lags': [
    unheldFixes(BARE.call, 'https://example.com/a.git', ['alice']),
    [['nemia catalogs update alice', 'nemia factory upgrade mill --dry-run']],
  ],
};

describe('the ways out of a refused upgrade, by what refused it', () => {
  test.each(Object.entries(ROWS))('%s', (_, [remedies, lines]) => {
    assert.deepEqual(commands(remedies), lines);
  });
});

test('a setting typed and refused is replaced, and one the factory holds is laid over', () => {
  const mistyped = { key: 'budget', why: 'Mistyped', type: 'number', word: 'budget=lots' } as const;
  const wasOf = (sets: readonly string[]) => settingFixes(ASKED, sets, [mistyped]).map((one) => 'again' in one && one.again?.was);
  assert.deepEqual(wasOf(['region=eu', 'budget=lots']), [{ sets: 'budget=lots' }]);
  assert.deepEqual(wasOf(['region=eu']), [undefined]);
});
