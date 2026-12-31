/**
 * The words of the catalogs' verbs the client holds beside the general `get` and `delete`: a catalog added from its source
 * (`nemia catalogs add`), read again (`nemia catalogs update`) and given a trust label (`nemia catalogs trust`). Listed by
 * `commands-definitions.ts`. Pure.
 */
import { CLI, type Args, type CommandWords, type Flag } from './command.ts';
import { writerSpec } from './commands-writers.ts';
import { CATALOG_TRUSTS } from './words-catalog.ts';

/** The refusal of a trust label that is none of the three, naming them, or null where it is one or none was given. */
const trustWrong = (args: Args, command: string) =>
  typeof args.trust === 'string' && !(CATALOG_TRUSTS as readonly string[]).includes(args.trust)
    ? `${CLI} ${command} takes official, trusted or unreviewed as the trust label, not ${args.trust}: ${CLI} ${command} ${command === 'catalogs add' ? '<source> --trust trusted' : '<name> trusted'}`
    : null;

/** A value flag of `nemia catalogs add`, given once. */
const addFlag = (flag: '--ref' | '--name' | '--trust', key: string, takes: string) =>
  ({ flag, kind: 'text', key, takes, twice: `${CLI} catalogs add takes ${flag} once.` }) satisfies Flag;

/** `nemia catalogs add <source>`: a catalog added, its repository read for its items. */
export const CATALOGS_ADD_WORDS = {
  name: 'catalogs add',
  served: [{ endpoint: 'catalogs.add' }],
  usage: '<source> [--ref <ref>] [--name <name>] [--trust <trust>]',
  help: [
    'a catalog added: a repository read for its items, a Claude Code plugin',
    'marketplace or a repository of skills. The source is owner/repo on GitHub,',
    'a git URL, or the absolute path of a git repository on this machine.',
    'It starts unreviewed unless you say --trust official, trusted or unreviewed',
  ],
  spec: writerSpec(
    'catalogs add',
    '<source> [--ref <ref>] [--name <name>] [--trust <trust>]',
    [{ key: 'source', takes: 'required', kind: 'text' }],
    [
      addFlag('--ref', 'ref', '--ref takes a branch or a tag of the source: nemia catalogs add <source> --ref <ref>'),
      addFlag('--name', 'name', '--name takes the name to keep the catalog under: nemia catalogs add <source> --name <name>'),
      addFlag('--trust', 'trust', '--trust takes official, trusted or unreviewed: nemia catalogs add <source> --trust trusted'),
    ],
  ),
  check: (args) => trustWrong(args, 'catalogs add'),
  writes: true,
  class: 'act',
  only: {
    side: 'cli',
    why: "the api serves it as the Catalog's `add` verb of `objects`' Api (`POST /api/catalogs`), which calls this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;

/** `nemia catalogs update <name>`: the catalog's repository read again at the tip of its ref. */
export const CATALOGS_UPDATE_WORDS = {
  name: 'catalogs update',
  served: [{ endpoint: 'catalogs.update' }],
  usage: '<name>',
  help: ["a catalog's repository read again at the tip of its ref: its items are", 'listed again and its trust label kept'],
  spec: writerSpec('catalogs update', '<name>', [{ key: 'name', takes: 'required', kind: 'name' }], []),
  writes: true,
  class: 'act',
  only: {
    side: 'cli',
    why: "the api serves it as the Catalog's `update` verb of `objects`' Api (`POST /api/catalogs/:name/update`), which calls this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;

/** `nemia catalogs trust <name> <trust>`: the catalog's trust label set. */
export const CATALOGS_TRUST_WORDS = {
  name: 'catalogs trust',
  served: [{ endpoint: 'catalogs.put', tool: false }],
  port: { through: 'apply' },
  usage: '<name> <trust>',
  help: [
    'the trust label of a catalog set to official, trusted or unreviewed. It is',
    'shown on the catalog and on each skill installed from it. A factory upgrade',
    'that takes code to run from an unreviewed catalog is filed by a person alone',
  ],
  spec: writerSpec(
    'catalogs trust',
    '<name> <trust>',
    [
      { key: 'name', takes: 'required', kind: 'name' },
      { key: 'trust', takes: 'required', kind: 'name', port: { keys: ['spec'] } },
    ],
    [],
  ),
  check: (args) => trustWrong(args, 'catalogs trust'),
  writes: true,
  class: 'act',
  only: {
    side: 'cli',
    why: "the api serves it as the Catalog's `put` verb of `objects`' Api (`PUT /api/catalogs/:name`), which calls this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;
