/**
 * What the commands the client holds (`COMMAND_WORDS`) refuse of a command line before anything is asked, read by their own words here
 * (`parseArgv` and each command's `check`), and what they read of one: `retry`'s and `say`'s lines, a flag read wherever it stands, the
 * line a refusal shows, and, one table (`REFUSALS`), each refusal matched by the command, flag and fix it names, never by its whole
 * sentence. Moved from the orchestrator's `src/command/command.test.ts` with the words.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import {
  type Args,
  COMMAND_WORDS,
  CommandRefused,
  commandLine,
  decidedTyped,
  declineTyped,
  parseArgv,
  RETIRED_COMMANDS,
  retiredIn,
  type Spec,
} from 'objects';

/** The words of the command the client holds named `name`. */
const words = (name: string) => COMMAND_WORDS.find((w) => w.name === name) ?? assert.fail(`${name} is a command the client holds`);

const RETRY = words('retry');
const SAY = words('say');

/** The refusal's words `parseArgv` throws on `argv` as a `CommandRefused`, or none. */
function refusalOf(argv: readonly string[], spec: Spec) {
  try {
    parseArgv(spec, argv);
    return undefined satisfies string | undefined;
  } catch (err) {
    assert.ok(err instanceof CommandRefused, String(err));
    return err.message satisfies string | undefined;
  }
}

/** That `said` is a refusal, and names each of `fixes`: the command, the flag, the value or the form its fix turns on. */
function names(said: string | null | undefined, ...fixes: string[]) {
  assert.ok(said, 'refused');
  for (const fix of fixes) assert.ok(said.includes(fix), `${said} names ${fix}`);
}

/** What the command `name` refuses of `argv` before anything is asked, its parser's words or its check's; null where it takes it. */
function refusedBy(name: string, argv: readonly string[]) {
  const command = words(name);
  try {
    const args: Args | undefined = parseArgv(command.spec, argv);
    assert.ok(args, `nemia ${name} ${argv.join(' ')} is given too little`);
    return (command.check?.(args) ?? null) satisfies string | null;
  } catch (err) {
    assert.ok(err instanceof CommandRefused, String(err));
    return err.message satisfies string | null;
  }
}

test('approve --decline-file with no words, its own or --message, is refused; and one with either is taken, as is a path accepted', () => {
  const approve = (...flags: string[]) => refusedBy('approve', ['r-1', 'ship', ...flags]);
  for (const typed of ['docs/a.md', 'docs/a.md='])
    names(approve('--decline-file', typed), '--decline-file', '--message', 'nemia approve r-1 ship');
  assert.equal(approve('--decline-file', 'docs/a.md=say why'), null);
  assert.equal(approve('--decline-file', 'docs/a.md', '--message', 'no'), null);
  assert.equal(approve('--accept-file', 'docs/a.md', '--accept-file', 'docs/b.md'), null);
  names(approve('--off', '--accept-file', 'docs/a.md'), '--off', 'nemia approve r-1 ship --off');
});

describe('whose decision an answer was, as its flags say it', () => {
  /** Each command that takes the two flags, with a line it takes as it is. */
  const ANSWERS = [
    ['approve', ['r-1', 'ship']],
    ['retry', ['r-1', 'ship', '--message', 'fix it']],
    ['proposals approve', ['a-change']],
    ['proposals decline', ['a-change']],
  ] as const;
  for (const [name, argv] of ANSWERS)
    test(`${name}: either flag is taken and fills \`decided\`; both at once are refused, naming each`, () => {
      const typed = (...flags: string[]) => decidedTyped(parseArgv(words(name).spec, [...argv, ...flags]) ?? assert.fail('read'));
      assert.deepEqual([typed(), typed('--own'), typed('--word-of', 'ann')], [undefined, { how: 'own' }, { how: 'relayed', of: 'ann' }]);
      for (const flags of [[], ['--own'], ['--word-of', 'ann']]) assert.equal(refusedBy(name, [...argv, ...flags]), null, flags.join(' '));
      names(refusedBy(name, [...argv, '--own', '--word-of', 'ann']), '--own', '--word-of');
      const flags = (words(name).spec.flags ?? []).filter(({ flag }) => flag === '--own' || flag === '--word-of');
      assert.deepEqual(
        flags.map(({ port }) => port),
        [{ keys: ['decided'] }, { keys: ['decided'] }],
        "the port's tool takes the key both fill",
      );
    });
  for (const flag of [['--own'], ['--word-of', 'ann']]) {
    test(`${flag[0]} on a call that answers nothing is refused, naming it`, () => {
      names(refusedBy('approve', ['r-1', 'ship', '--off', ...flag]), '--off');
      for (const nothing of [[], ['--recheck'], ['--round'], ['--off']])
        names(refusedBy('retry', ['r-1', 'ship', ...nothing, ...flag]), '--own', '--word-of');
    });
  }
});

test('a declined file is cut at the longest path the gate lists, since a path may hold =, and at the first = where it lists none', () => {
  const listed = ['docs/a=b.md', 'docs/a'];
  assert.deepEqual(declineTyped('docs/a=b.md=no: x=1', listed), { path: 'docs/a=b.md', message: 'no: x=1' });
  assert.deepEqual(declineTyped('docs/a=b.md', listed), { path: 'docs/a=b.md' });
  assert.deepEqual(declineTyped('docs/c.md=no', listed), { path: 'docs/c.md', message: 'no' });
});

test('retry --off takes back an ask and asks nothing: refused beside each flag that asks, taken alone and with --round', () => {
  for (const asks of [
    ['--fresh'],
    ['--model', 'm'],
    ['--recheck'],
    ['--recheck', '--check', 'lint'],
    ['--message', 'why'],
    ['--answer', '1=a'],
    ['--budget', '5'],
  ])
    names(refusedBy('retry', ['r-1', 'impl', '--off', ...asks]), '--off', 'nemia retry r-1 impl --off');
  names(refusedBy('retry', ['r-1', '--round', '--off', '--budget', '5']), 'nemia retry r-1 --round --off');
  assert.equal(refusedBy('retry', ['r-1', 'impl', '--off']), null);
  assert.equal(refusedBy('retry', ['r-1', 'impl', '--continue', '--off']), null);
  assert.equal(refusedBy('retry', ['r-1', '--round', '--off']), null);
  assert.equal(refusedBy('retry', ['r-1', 'review', '--round', '--off']), null);
});

test('refresh --off goes with --base alone', () => {
  names(refusedBy('refresh', ['r-1', '--off']), '--base --off', 'nemia refresh r-1');
  names(refusedBy('refresh', ['r-1', 'review', '--off']), 'nemia refresh r-1 review --base --off');
  assert.equal(refusedBy('refresh', ['r-1', '--base', '--off']), null);
  assert.equal(refusedBy('refresh', ['r-1', 'review', '--base', '--off']), null);
});

test('refresh --message goes with --base, not blank, and never with --off', () => {
  names(refusedBy('refresh', ['r-1', '--message', 'fix it']), '--base', 'nemia refresh r-1');
  names(refusedBy('refresh', ['r-1', '--base', '--message', ' ']), '--message');
  names(refusedBy('refresh', ['r-1', '--base', '--off', '--message', 'fix it']), '--message', '--off');
  assert.equal(refusedBy('refresh', ['r-1', '--base', '--message', 'fix it']), null);
  assert.equal(refusedBy('refresh', ['r-1', 'review', '--base', '--message', 'fix it']), null);
});

test("retry's command line keeps today's refusals", () => {
  names(refusalOf(['r-1', 'impl', '--fresh', '--recheck'], RETRY.spec), 'nemia retry', '--continue, --fresh, --model <m>, --recheck');
  names(
    refusalOf(['r-1', 'impl', '--message', '--fresh'], RETRY.spec),
    '--message takes',
    'nemia retry <runId> <step> --message "<answer>"',
    '--message=--fresh',
  );
  assert.deepEqual(parseArgv(RETRY.spec, ['r-1', 'impl', '--message=--fresh']), {
    mode: 'continue',
    runId: 'r-1',
    step: 'impl',
    message: '--fresh',
  });
  assert.deepEqual(parseArgv(RETRY.spec, ['r-1', 'impl', '--model', 'm']), {
    mode: 'fresh',
    runId: 'r-1',
    step: 'impl',
    model: 'm',
  });
});

test("say's words are every argument after its step, joined", () => {
  assert.deepEqual(parseArgv(SAY.spec, ['r-1', 'impl', 'look', '--at', 'this']), { runId: 'r-1', step: 'impl', text: 'look --at this' });
  assert.equal(parseArgv(SAY.spec, ['r-1']), undefined);
});

describe("a table command's flag is read wherever it stands among the positionals, before them as after", () => {
  const rows: readonly (readonly [row: string, spec: Spec, after: readonly string[], before: readonly string[]])[] = [
    ['retry --budget', RETRY.spec, ['r-1', '--budget', '5'], ['--budget', '5', 'r-1']],
  ];
  for (const [row, spec, after, before] of rows)
    test(row, () => {
      const read = parseArgv(spec, after);
      assert.ok(read, `${after.join(' ')} is read`);
      assert.deepEqual(parseArgv(spec, before), read);
    });
});

test('the command line a table command shows names what was given', () => {
  assert.equal(commandLine(RETRY, { runId: 'r-1', step: 'impl' }), 'nemia retry r-1 impl');
  assert.equal(commandLine(SAY, { runId: 'r-1', step: 'impl', text: 'hi' }), 'nemia say r-1 impl');
  const add = words('factory add');
  assert.equal(commandLine(add, {}, { volumes: '<path>:rw' }), 'nemia factory add <name> --volume <path>:rw');
});

/** What each flag `nemia stats` takes, as its refusal of one it does not take lists them. */
const STATS_FLAGS = ['--view', '--from', '--to', '--by', '--agent', '--step', '--factory', '--workflow', '--repo', '--line', '--json'];

/**
 * The commands a flag none of them takes was typed to, the words that fill their required arguments, and whether, typed where those
 * stand, it is refused as the argument left out (the command says its refusal of one, `missing`) or as the flag (`flagFirst`).
 */
const STRAY: ReadonlyArray<readonly [string, readonly string[], 'missing' | 'flag']> = [
  ['start', ['build it'], 'flag'],
  ['inbox add', ['an idea'], 'missing'],
  ['inbox queue', ['card'], 'missing'],
  ['inbox resend', ['card'], 'missing'],
  ['factory add', ['f'], 'missing'],
  ['factory words', ['f'], 'missing'],
  ['agents custom', ['scribe'], 'flag'],
  ['pause', [], 'flag'],
  ['resume', [], 'flag'],
];

/**
 * A command the client holds, a command line, and what it refuses of it before anything is asked: the fragments it names — the command,
 * the flag, the value and the fix — and those it must not; null where it takes the line.
 */
type Refused = readonly [row: string, command: string, argv: readonly string[], said: readonly string[] | null, not?: readonly string[]];

const REFUSALS: readonly Refused[] = [
  ...[[], ['--until', 'a'], ['-x', '--off']].map(
    (argv) => [`hold, the run left out: ${argv.join(' ')}`, 'hold', argv, ['nemia hold takes the run first', '--off']] satisfies Refused,
  ),
  ...[['--until'], ['--until', '--off'], ['--until', '-a'], ['--until=']].map(
    (argv) =>
      [`hold, --until given no run: ${argv.join(' ')}`, 'hold', ['r-x', ...argv], ['--until takes the run to wait on']] satisfies Refused,
  ),
  ['hold, --until and --off', 'hold', ['r-x', '--until', 'a', '--off'], ['takes --until or --off, not both', 'lift the hold first']],
  ['hold, --off with --why', 'hold', ['r-x', '--off', '--why', 'w'], ['nemia hold --off', 'takes no --why or --by']],
  ['hold, a flag it does not take', 'hold', ['r-x', '--after', 'a'], ['nemia hold does not take --after']],
  ['hold, --why given a flag', 'hold', ['r-x', '--until', 'a', '--why', '--x'], ['--why takes the words for why the run is held']],
  ['hold, --by only blanks', 'hold', ['r-x', '--until', 'a', '--by', ' '], ['--by takes', 'only blanks', 'leave --by out']],
  ['hold, --by twice', 'hold', ['r-x', '--until', 'a', '--by', 'a', '--by', 'b'], ['nemia hold takes --by once']],
  ['hold, --until twice with --why', 'hold', ['r-x', '--until', 'a', '--until', 'b', '--why', 'w'], null],
  ['hold, --off twice', 'hold', ['r-x', '--off', '--off'], null],
  ['release, a flag it does not take', 'release', ['r-x', '--off'], ['nemia release takes one run']],
  ['assign, the run left out', 'assign', [], ['nemia assign takes the run first', '--off']],
  ['assign, --off with --to', 'assign', ['r-x', '--off', '--to', 'ann'], ['nemia assign --off', 'takes no --to, --why or --for']],
  ['assign, --off with --for', 'assign', ['r-x', '--off', '--for', '1h'], ['takes no --to, --why or --for']],
  ['assign, --for out of its form', 'assign', ['r-x', '--for', 'ten'], ['--for', '1s to 23h', '--for 2h']],
  ['assign, --for given a flag', 'assign', ['r-x', '--for', '--off'], ['--for takes how long an ask may wait on the assignee']],
  ['assign, --for twice', 'assign', ['r-x', '--for', '1h', '--for', '2h'], ['nemia assign takes --for once']],
  ['assign, --to only blanks', 'assign', ['r-x', '--to', ' '], ['--to takes', 'only blanks', 'leave --to out']],
  ['assign, --to too long', 'assign', ['r-x', '--to', 'b'.repeat(65)], ['--to takes at most 64', 'given 65']],
  ['assign, a flag it does not take', 'assign', ['r-x', '--until', 'a'], ['nemia assign does not take --until']],
  ['assign, the run alone', 'assign', ['r-x'], null],
  ['assign, who, why and for', 'assign', ['r-x', '--to', 'ann', '--why', 'reading it', '--for', '2h'], null],
  ['assign, --off', 'assign', ['r-x', '--off'], null],

  ['pause, --why given a flag', 'pause', ['--why', '--by'], ['--why takes the words for why the store is paused']],
  ['pause, --why given a word starting -', 'pause', ['--why', '--x'], ['--why takes the words for why the store is paused']],
  ['pause, --by given nothing', 'pause', ['--by'], ['--by takes who pauses it']],
  ['pause, --why only blanks', 'pause', ['--why', ' \n '], ['--why takes', 'only blanks', 'leave --why out']],
  ['pause, --by too long', 'pause', ['--by', 'b'.repeat(65)], ['--by takes at most 64', 'given 65', 'shorter']],
  ['pause, --by twice', 'pause', ['--by', 'a', '--by', 'b'], ['nemia pause takes --by once']],
  ['pause, a word', 'pause', ['now'], ['nemia pause does not take now']],
  ['pause, --now given a value', 'pause', ['--now', '--now=yes'], ['nemia pause does not take --now=yes']],
  ['pause, --timeout with --now', 'pause', ['--timeout', '10m', '--now'], ['--timeout', '--now']],
  ['pause, --timeout out of its form', 'pause', ['--timeout', 'ten'], ['--timeout', '1s to 23h']],
  ['pause, --timeout', 'pause', ['--timeout', '90s'], null],
  ['pause, why and by', 'pause', ['--why', 'merging by hand', '--by=ann'], null],
  ['pause, nothing', 'pause', [], null],
  ['pause, now with yes', 'pause', ['--now', '--yes', '--why', 'the bill'], null],
  ['resume, a flag', 'resume', ['--all'], ['nemia resume takes no --all', 'whoever paused it']],
  ['resume, nothing', 'resume', [], null],

  ...[
    [['--artifact'], '--artifact'],
    [['a', '-x'], '-x'],
    [['--yes=1'], '--yes=1'],
  ].map(
    ([argv, arg]) =>
      [
        `prune, a flag it does not take: ${(argv as string[]).join(' ')}`,
        'prune',
        argv as string[],
        [`nemia prune does not take ${arg as string}.`, '--unmerged, --artifacts and --yes'],
      ] satisfies Refused,
  ),
  ['prune, a run with every switch', 'prune', ['a', '--unmerged', '--artifacts', '--yes'], null],

  ['logs, a run and a step', 'logs', ['r', 's'], null],
  ['logs, a word more', 'logs', ['r', 's', 'extra'], ['nemia logs', "one run's id and one step's name", 'not extra.']],
  ['logs, a flag more', 'logs', ['r', 's', '--last'], ['nemia logs', "one run's id and one step's name", 'not --last.']],
  ['logs, its last lines', 'logs', ['r', 's', '--tail', '5'], null],
  ['logs, a count of lines left out', 'logs', ['r', 's', '--tail'], ['nemia logs', '--tail 50']],

  ...[['--from'], ['--from', '--to'], ['--from', '--to', '2026-09-30'], ['--from', '']].map(
    (argv) =>
      [`stats, --from given no day: ${JSON.stringify(argv)}`, 'stats', argv, ['--from takes a day', 'YYYY-MM-DD']] satisfies Refused,
  ),
  ['stats, --agent given nothing', 'stats', ['--agent='], ["--agent takes an agent's name"]],
  ['stats, --by given a flag', 'stats', ['--by=--line'], ['--by', 'agent, step, factory, workflow, repo']],
  ['stats, --by twice', 'stats', ['--by', 'agent', '--by', 'step'], ['nemia stats takes --by once']],
  ['stats, --line twice', 'stats', ['--line', '--line'], null],
  ['stats, a flag it does not take', 'stats', ['--nope'], ['nemia stats does not take --nope.', ...STATS_FLAGS]],
  ['stats, a word', 'stats', ['stray'], ['nemia stats does not take stray.', ...STATS_FLAGS]],
  [
    'stats, --by a key the query does not take',
    'stats',
    ['--by', 'colour'],
    ['--by', 'agent, step, factory, workflow, repo', 'not "colour"'],
  ],
  ['stats, --to a day that is none', 'stats', ['--to', '2026-13-40'], ['--to', 'YYYY-MM-DD', 'UTC', 'not "2026-13-40"']],
  [
    'stats, days out of order',
    'stats',
    ['--from', '2026-09-30', '--to', '2026-09-01'],
    ['--from 2026-09-30', '--to 2026-09-01', 'earlier day first'],
  ],
  [
    'stats, --view a view that is none',
    'stats',
    ['--view', 'nope'],
    ['--view', 'all, headline, overview, factories, steps, agents, skills, checks'],
  ],
  ['stats, a view with --by', 'stats', ['--view', 'steps', '--by', 'agent'], ['--by', 'drop it']],
  ['stats, a view with --tally', 'stats', ['--view', 'agents', '--tally', 'x'], ['--tally', 'drop it']],
  ['stats, a view with --line', 'stats', ['--view', 'checks', '--line'], ['--line', 'drop it']],
  ...['agent', 'step', 'workflow', 'repo'].map(
    (key) =>
      [`stats, the idle time with --${key}`, 'stats', ['--view', 'idle', `--${key}`, 'x'], [`--${key}`, 'drop it']] satisfies Refused,
  ),
  ['stats, the idle time with a label', 'stats', ['--view', 'idle', '-l', 'team=core'], ['drop it']],
  ['stats, the idle time of one factory', 'stats', ['--view', 'idle', '--factory', 'x'], null],
  ['stats, the whole read with --by', 'stats', ['--view', 'all', '--by', 'agent'], null],
  ['stats, a whole query', 'stats', ['--from', '2026-09-01', '--to', '2026-09-30', '--by', 'agent', '--repo', '/r'], null],

  ...STRAY.flatMap(
    ([command, required, where]) =>
      [
        [`${command}, a flag it does not take after its arguments`, command, [...required, '--nope'], [`nemia ${command}`, '--nope']],
        ...(required.length > 0
          ? [
              where === 'missing'
                ? ([
                    `${command}, a flag where its arguments stand: the argument left out`,
                    command,
                    ['--nope'],
                    [`nemia ${command} takes`],
                    ['--nope'],
                  ] as const)
                : ([
                    `${command}, a flag where its arguments stand: the flag`,
                    command,
                    ['--nope'],
                    [`nemia ${command}`, '--nope'],
                  ] as const),
            ]
          : []),
      ] satisfies Refused[],
  ),
  ['factory move, no --to', 'factory move', ['f'], ['--to <context>', 'nemia config get-contexts']],
  ['factory move, --volume with no =', 'factory move', ['f', '--to', 'b', '--volume', '/src/a'], ['--volume <name>=<url|path>', '/src/a']],
  ['factory move, --volume with no value', 'factory move', ['f', '--to', 'b', '--volume', 'data='], ['--volume <name>=<url|path>']],
  ['factory move, --volume with no name', 'factory move', ['f', '--to', 'b', '--volume', '=/srv/data'], ['--volume <name>=<url|path>']],
  [
    'factory move, the retired --repo',
    'factory move',
    ['f', '--to', 'b', '--repo', '/src/a=/srv/a'],
    ['--repo', '--volume <name>=<url|path>'],
  ],
  [
    'factory move, the retired --repo=',
    'factory move',
    ['f', '--to', 'b', '--repo=/src/a=/srv/a'],
    ['--repo', '--volume <name>=<url|path>'],
  ],
  ['factory move, --from as --to', 'factory move', ['f', '--to', 'b', '--from', 'b'], ['--from', '--to', 'nemia config get-contexts']],
  ['factory move, --cards neither word', 'factory move', ['f', '--to', 'b', '--cards', 'some'], ['--cards follow|stay']],
  ['factory home, --claude-md neither word', 'factory home', ['acme', '--claude-md', 'maybe'], ['--claude-md on|off']],
  ['factory home, no factory', 'factory home', [], ['nemia factory home <factory>']],
  ['factory home, a third word', 'factory home', ['acme', '/r', 'x'], ['nemia factory home <factory>']],
  ['factory home, every word', 'factory home', ['acme', '/r', '--claude-md', 'on'], null],
  [
    'factory move, every flag',
    'factory move',
    ['f', '--to', 'b', '--from', 'a', '--volume', 'shop=https://h/o/r.git', '--volume', '/a=/srv/a', '--volume', 'v=/x', '--cards', 'stay'],
    null,
  ],
];

describe('REFUSED: what each command the client holds refuses of its command line, before anything is asked', () => {
  for (const [row, command, argv, said, not = []] of REFUSALS)
    test(row, () => {
      const refused = refusedBy(command, argv);
      if (said === null) return assert.equal(refused, null);
      names(refused, ...said);
      for (const word of not) assert.ok(!refused?.includes(word), `${refused} names ${word}`);
    });
});

test('REFUSED: the retired `say --as` and `chat speakers|allow|disallow`, each naming the token an agent speaks with instead', () => {
  names(refusedBy('say', ['r-1', 'impl', '--as', 'operator', 'cut', 'it']), '--as', 'nemia token add', '--user');
  assert.equal(refusedBy('say', ['r-1', 'impl', 'cut', '--as', 'operator']), null, 'an --as among the words is words');
  for (const line of [
    ['chat', 'speakers'],
    ['chat', 'allow', 'operator'],
    ['chat', 'disallow', 'operator'],
  ])
    names(retiredIn(line), `nemia ${line.slice(0, 2).join(' ')}`, 'nemia token add', '--user');
  assert.equal(retiredIn(['chat']), undefined, 'a line that opens with no retired command');
  assert.equal(retiredIn(['say', 'r-1', 'impl', 'hi']), undefined);
  assert.ok(![...RETIRED_COMMANDS.keys()].some((name) => COMMAND_WORDS.some((w) => w.name === name)), 'no retired name is a command');
});

test('REFUSED: nemia condition --reason of a form that is no CamelCase code, given twice; a code of the form is taken with any status', () => {
  const line = ['r-1', 'land', 'landed', '--status', 'Unknown'];
  for (const bad of ['queued', 'Queued-1', '1Queued'])
    names(refusedBy('condition', [...line, '--reason', bad]), '--reason', '--reason Queued');
  for (const status of ['True', 'False', 'Unknown'])
    assert.equal(refusedBy('condition', ['r-1', 'land', 'landed', '--status', status, '--reason', 'Merged']), null);
  assert.equal(refusedBy('condition', line), null);
  names(refusedBy('condition', [...line, '--reason', 'A', '--reason', 'B']), '--reason');
});

test('nemia condition with two words is a duty of the run, taken as three are; REFUSED: --unblock there, which speaks of a step', () => {
  for (const status of ['True', 'False', 'Unknown'])
    assert.equal(refusedBy('condition', ['r-1', 'preview-gone', '--status', status]), null);
  assert.equal(refusedBy('condition', ['r-1', 'preview-gone', '--status', 'True', '--try', '2', '--reason', 'Skipped']), null);
  names(refusedBy('condition', ['r-1', 'preview-gone', '--status', 'False', '--unblock', 'person']), '--unblock', '<step>');
});

test('REFUSED: nemia condition --subject that is no short line, --link that is no web address or has no --subject, and either on a duty', () => {
  const line = ['r-1', 'land', 'landed', '--status', 'Unknown'];
  assert.equal(refusedBy('condition', [...line, '--subject', '#12', '--link', 'https://example.com/12']), null);
  assert.equal(refusedBy('condition', [...line, '--subject', '#12']), null);
  names(refusedBy('condition', [...line, '--subject', 'two\nlines']), '--subject');
  names(refusedBy('condition', [...line, '--subject', '#12', '--link', 'javascript:alert(1)']), '--link');
  names(refusedBy('condition', [...line, '--link', 'https://example.com/12']), '--link', '--subject');
  names(refusedBy('condition', ['r-1', 'preview-gone', '--status', 'True', '--subject', '#12']), '--subject');
});

test('REFUSED: nemia condition --unblock with a word that is none of the three, and beside a status that is not False', () => {
  const line = ['r-1', 'implement', 'ci'];
  names(refusedBy('condition', [...line, '--status', 'False', '--unblock', 'later']), '--unblock', 'recheck', 'retry', 'person');
  names(refusedBy('condition', [...line, '--status', 'True', '--unblock', 'person']), '--unblock', '--status False');
  for (const unblock of ['recheck', 'retry', 'person'])
    assert.equal(
      refusedBy('condition', [...line, '--status', 'False', '--unblock', unblock]),
      null,
      `--unblock ${unblock} beside False is taken`,
    );
});
