/**
 * The words of the skills' verbs the client holds beside the general `apply` (`commands-writers.ts`): a skill installed from
 * its source into
 * the person's library (`nemia skills add`), and an installed skill updated on the person's word (`nemia skills update`). Listed by
 * `commands-definitions.ts`. Pure.
 */
import { CLI, type CommandWords, type Flag } from './command.ts';
import { writerSpec } from './commands-writers.ts';

/** A value flag of `nemia skills add`, given once. */
const addFlag = (flag: '--skill' | '--ref', key: string, takes: string) =>
  ({ flag, kind: 'text', key, takes, twice: `${CLI} skills add takes ${flag} once: one skill is installed at a time.` }) satisfies Flag;

/** `nemia skills add <source>`: a skill installed whole from its source into your library, pinned at one commit. */
export const SKILLS_ADD_WORDS = {
  name: 'skills add',
  served: [{ endpoint: 'skills.install', tool: false }],
  usage: '<source> [--skill <name>] [--ref <ref>]',
  help: [
    'a skill installed from its source into your library: its whole folder at',
    'one commit, scripts and pictures too, with its license, pinned. The source',
    'is owner/repo on GitHub, a GitHub folder URL, a git URL, or the absolute',
    'path of a git repository on this machine. Add it to a factory with',
    'nemia library add skill <name> --factory <factory>',
  ],
  spec: writerSpec(
    'skills add',
    '<source> [--skill <name>] [--ref <ref>]',
    [{ key: 'source', takes: 'required', kind: 'text' }],
    [
      addFlag(
        '--skill',
        'skill',
        '--skill takes the name of the skill to install where the source holds several: nemia skills add <source> --skill <name>',
      ),
      addFlag('--ref', 'ref', '--ref takes a branch or a tag of the source: nemia skills add <source> --ref <ref>'),
    ],
  ),
  writes: true,
  class: 'act',
  only: {
    side: 'cli',
    why: "the api serves it as the Skill's `install` verb of `objects`' Api (`POST /api/skills/install`), which calls this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;

/**
 * `nemia skills update [<name>]`: an installed skill updated to the commit its ref names now; with no name, what each would
 * change, and nothing written.
 */
export const SKILLS_UPDATE_WORDS = {
  name: 'skills update',
  served: [{ endpoint: 'skills.update', tool: false }],
  usage: '[<name>] [--discard-edits]',
  help: [
    'an installed skill updated to the commit its ref names now, listing the',
    'files it changed. A skill you edited is kept, and the update refused,',
    'unless you add --discard-edits. With no name, lists each installed skill',
    'and what an update would change, and writes nothing',
  ],
  spec: writerSpec(
    'skills update',
    '[<name>] [--discard-edits]',
    [{ key: 'name', takes: 'optional', kind: 'name' }],
    [{ flag: '--discard-edits', kind: 'switch', key: 'discardEdits' }],
  ),
  check: (args) =>
    args.name === undefined && args.discardEdits === true
      ? `${CLI} skills update --discard-edits writes over an edit, and so names the skill: nemia skills update <name> --discard-edits`
      : null,
  writes: true,
  class: 'act',
  only: {
    side: 'cli',
    why: "the api serves it as the Skill's `update` verb of `objects`' Api (`POST /api/skills/:name/update`), which calls this entry's handler: no route of its own",
  },
} as const satisfies CommandWords;
