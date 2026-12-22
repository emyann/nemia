/**
 * The command line and the MCP port each have what the other has, or the table says why not (`objects`' `portBreaks`): the shipped table
 * breaks the rule nowhere, and a verb, a flag, an option of a general verb, a tool or a key planted on
 * one seat alone is refused, as is a reason that says nothing or is no longer true, and a verb said to be done by a general verb that does
 * not do it.
 */
import { describe, test } from 'vitest';
import assert from 'node:assert/strict';
import { Schema } from 'effect';
import { HttpApi, HttpApiEndpoint, HttpApiGroup, OpenApi } from 'effect/http-api';
import {
  Api,
  APPLY_WORDS,
  COMMAND_WORDS,
  type DescribedApi,
  GET_WORDS,
  HOLD_WORDS,
  LIBRARY_ADD_WORDS,
  portBreaks,
  type Spec,
} from 'objects';
import { CLI_VERBS } from '../src/command/command.ts';
import { TABLE } from '../src/command/commands.verb.ts';

type Entries = Parameters<typeof portBreaks>[0];

/** What each break of `entries` is about: its entry, its word, its seat and how it stands, never its sentence. */
const facts = (entries: Entries, api: DescribedApi = Api) =>
  portBreaks(entries, api).map(({ entry, word, seat, verdict }) => [entry, word, seat, verdict]);

test('the shipped table lacks nothing on one seat that it does not say why', () => {
  assert.deepEqual(
    portBreaks([...TABLE, ...CLI_VERBS], Api).map((b) => b.message),
    [],
  );
});

test("every command the client holds is in the table: `COMMAND_WORDS`' names are entries of `TABLE` or `CLI_VERBS`", () => {
  const named = new Set([...TABLE, ...CLI_VERBS].map((entry) => entry.name));
  assert.deepEqual(
    COMMAND_WORDS.map((words) => words.name).filter((name) => !named.has(name)),
    [],
  );
});

/** `HOLD_WORDS` with `flags` in place of its own. */
const holding = (flags: Spec['flags']) => ({ ...HOLD_WORDS, spec: { ...HOLD_WORDS.spec, flags } });

/** `GET_WORDS` with `flags` in place of its own. */
const getting = (flags: Spec['flags']) => ({ ...GET_WORDS, spec: { ...GET_WORDS.spec, flags } });

test('two shipped verbs the plants start from stand whole', () => {
  assert.deepEqual(facts([HOLD_WORDS]), []);
  assert.deepEqual(facts([GET_WORDS]), []);
});

describe('REFUSED: planted on the command line alone', () => {
  test('a verb with no tool and no reason', () => {
    const planted = { name: 'planted', usage: '', help: ['a planted verb'], spec: { positionals: [], flags: [], unknown: String } };
    assert.deepEqual(facts([planted]), [['planted', null, 'cli', 'unsaid']]);
  });
  test('a flag of a verb with a tool', () => {
    const planted = holding([...HOLD_WORDS.spec.flags, { flag: '--planted', kind: 'switch', key: 'planted' }]);
    assert.deepEqual(facts([planted]), [['hold', '--planted', 'cli', 'unsaid']]);
  });
  test('a positional of a verb with a tool', () => {
    const positionals = [...HOLD_WORDS.spec.positionals, { key: 'planted', takes: 'optional', kind: 'name' }] as const;
    assert.deepEqual(facts([{ ...HOLD_WORDS, spec: { ...HOLD_WORDS.spec, positionals } }]), [['hold', '<planted>', 'cli', 'unsaid']]);
  });
  test('an option of a general verb', () => {
    const planted = getting([...GET_WORDS.spec.flags, { flag: '--planted', kind: 'text', key: 'planted' }]);
    assert.deepEqual(facts([planted]), [['get', '--planted', 'cli', 'unsaid']]);
  });
  test('a verb with a tool that says no spec', () => {
    const { spec: _spec, ...bare } = HOLD_WORDS;
    assert.deepEqual(facts([bare]), [['hold', null, 'cli', 'unsaid']]);
  });
});

/** An api of one endpoint, `runs.hold`, whose body takes `until` and a key no flag gives. */
const PLANTED_API = HttpApi.make('planted').add(
  HttpApiGroup.make('runs').add(
    HttpApiEndpoint.post('hold', '/api/runs/:name/hold', {
      params: { name: Schema.String },
      payload: Schema.Struct({ until: Schema.optionalKey(Schema.String), planted: Schema.optionalKey(Schema.String) }),
      success: Schema.String,
    }).annotate(OpenApi.Description, 'Holds a run.'),
  ),
);

describe('REFUSED: planted on the port alone', () => {
  test('a tool no word of its verb picks', () => {
    const served = [...HOLD_WORDS.served, { endpoint: 'runs.release', as: 'planted_tool' }] as const;
    assert.deepEqual(
      facts([{ ...HOLD_WORDS, served }]).filter(([, word]) => word === 'planted_tool'),
      [['hold', 'planted_tool', 'port', 'unsaid']],
    );
  });
  test("a key of a verb's second tool, though a flag of its first has that name", () => {
    const served = [{ endpoint: 'runs.hold' }, { endpoint: 'runs.assign', as: 'unhold' }] as const;
    assert.deepEqual(
      facts([{ ...HOLD_WORDS, served }]).filter(([, word]) => word === 'unhold.why'),
      [['hold', 'unhold.why', 'port', 'unsaid']],
    );
  });
  test('a namespace no word gives and no reason covers', () => {
    const { port: _port, ...silent } = HOLD_WORDS;
    assert.deepEqual(facts([silent]), [
      ['hold', 'hold.namespace', 'port', 'unsaid'],
      ['hold', 'unhold.namespace', 'port', 'unsaid'],
    ]);
  });
  test('a key of an endpoint no word gives', () => {
    const planted = {
      name: 'hold',
      usage: '',
      help: ['a planted verb'],
      served: [{ endpoint: 'runs.hold' }],
      spec: {
        positionals: [{ key: 'name', takes: 'required', kind: 'name' }],
        flags: [{ flag: '--until', kind: 'text', key: 'until' }],
        unknown: String,
      },
    } as const;
    assert.deepEqual(facts([planted], PLANTED_API), [['hold', 'hold.planted', 'port', 'unsaid']]);
  });
  test('a key of a general tool no option gives', () => {
    const planted = getting(GET_WORDS.spec.flags.filter(({ flag }) => flag !== '--limit'));
    assert.deepEqual(facts([planted]), [['get', 'get.limit', 'port', 'unsaid']]);
  });
  test('a verb the api alone serves that says no reason', () => {
    const planted = { name: 'planted', usage: '', help: ['a planted verb'], only: { side: 'api', why: ' ' } } as const;
    assert.deepEqual(facts([planted]), [['planted', null, 'port', 'blank']]);
  });
});

describe('REFUSED: a reason that says nothing, or that is no longer true', () => {
  test('a blank one, of a verb and of a flag', () => {
    const verb = { name: 'planted', usage: '', help: ['a planted verb'], port: { off: ' ' } };
    assert.deepEqual(facts([verb]), [['planted', null, 'cli', 'blank']]);
    const flag = holding([...HOLD_WORDS.spec.flags, { flag: '--planted', kind: 'switch', key: 'planted', port: { off: '' } }]);
    assert.deepEqual(facts([flag]), [['hold', '--planted', 'cli', 'blank']]);
  });
  test('one of a verb that has a tool, and of a flag whose key the tool takes', () => {
    assert.deepEqual(facts([{ ...HOLD_WORDS, port: { off: 'it has none' } }])[0], ['hold', null, 'cli', 'stale']);
    const flag = holding(HOLD_WORDS.spec.flags.map((f) => (f.flag === '--until' ? { ...f, port: { off: 'it has none' } } : f)));
    assert.ok(facts([flag]).some(([, word, seat, verdict]) => word === '--until' && seat === 'cli' && verdict === 'stale'));
  });
  test("one of a flag's `only`, whose key the tool takes", () => {
    const only = { side: 'cli', why: 'no key of the tool' } as const;
    const flag = holding(HOLD_WORDS.spec.flags.map((f) => (f.flag === '--why' ? { ...f, only } : f)));
    assert.ok(facts([flag]).some(([, word, seat, verdict]) => word === '--why' && seat === 'cli' && verdict === 'stale'));
  });
  test('one of `own` that names no tool or key of the verb', () => {
    assert.deepEqual(facts([{ ...HOLD_WORDS, port: { own: { ...HOLD_WORDS.port.own, gone: 'a key there was' } } }]), [
      ['hold', 'gone', 'port', 'stale'],
    ]);
  });
});

describe('REFUSED: a verb said to be done by a general verb that does not do it', () => {
  test('the shipped one the plants start from stands whole beside that verb, and not without it', () => {
    assert.deepEqual(facts([LIBRARY_ADD_WORDS, APPLY_WORDS]), []);
    assert.deepEqual(facts([LIBRARY_ADD_WORDS]), [['library add', null, 'cli', 'unsaid']]);
  });
  test('one whose endpoint that verb does not reach', () => {
    const planted = { ...LIBRARY_ADD_WORDS, served: [{ endpoint: 'libraryadds.delete', tool: false }] } as const;
    assert.deepEqual(facts([planted, APPLY_WORDS]), [['library add', null, 'cli', 'unsaid']]);
  });
  test('one that links no endpoint', () => {
    const { served: _served, ...planted } = LIBRARY_ADD_WORDS;
    assert.deepEqual(facts([planted, APPLY_WORDS]), [['library add', null, 'cli', 'unsaid']]);
  });
  test('one that has a tool of its own besides', () => {
    const planted = { ...LIBRARY_ADD_WORDS, served: [{ endpoint: 'libraryadds.put' }] } as const;
    assert.deepEqual(facts([planted, APPLY_WORDS]), [['library add', null, 'cli', 'unsaid']]);
  });
  test('a flag of one that is no key of its endpoint and says no reason', () => {
    const flags = [...LIBRARY_ADD_WORDS.spec.flags, { flag: '--planted', kind: 'switch', key: 'planted' }] as const;
    const planted = { ...LIBRARY_ADD_WORDS, spec: { ...LIBRARY_ADD_WORDS.spec, flags } };
    assert.deepEqual(facts([planted, APPLY_WORDS]), [['library add', '--planted', 'cli', 'unsaid']]);
  });
});
