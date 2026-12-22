/**
 * The words of the skills' verbs the client holds beside the general `apply` (`commands-writers.ts`): a skill installed from
 * its source into
 * the person's library (`nemia skills add`), and an installed skill updated on the person's word (`nemia skills update`). Listed by
 * `commands-definitions.ts`. Pure.
 */
import { CLI, type Args, type CommandWords, type Flag } from './command.ts';
import { SKILL_GETS } from './words.ts';
import { writerSpec } from './commands-writers.ts';

/** A value flag of `nemia skills add`, given once. */
const addFlag = (flag: '--skill' | '--ref' | '--commit', key: string, takes: string) =>
  ({ flag, kind: 'text', key, takes, twice: `${CLI} skills add takes ${flag} once: one skill is installed at a time.` }) satisfies Flag;

/** `nemia skills add <source>`: a skill installed whole from its source into your library, pinned at one commit. */
export const SKILLS_ADD_WORDS = {
  name: 'skills add',
  served: [{ endpoint: 'skills.install' }],
  usage: '<source> [--skill <name>] [--ref <ref>] [--commit <commit>] [--dry-run]',
  help: [
    'a skill installed from its source into your library: its whole folder at',
    'one commit, scripts and pictures too, with its license, pinned. The source',
    'is owner/repo on GitHub, a GitHub folder URL, a page of skills.sh',
    '(https://www.skills.sh/<owner>/<repo>/<skill>), a git URL, or the absolute',
    'path of a git repository on this machine. With --dry-run it prints the',
    'commit and license an install would pin and writes nothing; --commit',
    'refuses the install where the ref names another commit now. Use it in a factory with',
    'nemia skills use <name> --gets named --factory <factory>',
  ],
  spec: writerSpec(
    'skills add',
    '<source> [--skill <name>] [--ref <ref>] [--commit <commit>] [--dry-run]',
    [{ key: 'source', takes: 'required', kind: 'text' }],
    [
      addFlag(
        '--skill',
        'skill',
        '--skill takes the name of the skill to install where the source holds several: nemia skills add <source> --skill <name>',
      ),
      addFlag('--ref', 'ref', '--ref takes a branch or a tag of the source: nemia skills add <source> --ref <ref>'),
      addFlag('--commit', 'commit', '--commit takes the commit a dry run showed: nemia skills add <source> --commit <commit>'),
      { flag: '--dry-run', kind: 'switch', key: 'dryRun' },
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
  served: [{ endpoint: 'skills.update' }],
  port: { own: { dryRun: 'at a shell an update with no name says what each installed skill would change, and writes nothing' } },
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

/** What `skills use` and `skills drop` take. */
const USE_USAGE = `<name> --gets <${SKILL_GETS.join('|')}> [--repository <volume>] --factory <factory>`;
const DROP_USAGE = '<name> --factory <factory>';

/** The factory a skill's row names, refused in the words of `command` where it is left out. */
const factoryFlag = (command: string, usage: string) =>
  ({
    flag: '--factory',
    kind: 'name',
    key: 'factory',
    port: { keys: ['namespace'] },
    takes: `--factory takes the factory whose list of skills it is: ${CLI} ${command} ${usage}`,
    twice: `${CLI} ${command} takes --factory once: one factory at a time.`,
  }) satisfies Flag;

/**
 * `nemia skills use <name> --gets <who> --factory <factory>`: who gets a skill in a factory, a library or Nemia's own skill added to its
 * list by it. A skill of the factory's folders is in its list by itself.
 */
export const SKILLS_USE_WORDS = {
  name: 'skills use',
  served: [{ endpoint: 'skilluses.put', tool: false }],
  port: { through: 'apply' },
  usage: USE_USAGE,
  help: [
    'say who gets a skill in a factory: every-run, one-repository (with',
    '--repository <volume>, for a skill no repository stores) or named, which only',
    "a step or an agent that names it gets. A library or Nemia's own skill is",
    "added to the factory's list by it; a skill of its folders is there already",
  ],
  spec: writerSpec(
    'skills use',
    USE_USAGE,
    [{ key: 'name', takes: 'required', kind: 'name' }],
    [
      {
        flag: '--gets',
        kind: 'name',
        key: 'gets',
        takes: `--gets takes who gets the skill, ${SKILL_GETS.join(', ')}: ${CLI} skills use ${USE_USAGE}`,
        twice: `${CLI} skills use takes --gets once.`,
      },
      {
        flag: '--repository',
        kind: 'name',
        key: 'repository',
        takes: `--repository takes the name of the volume of a repository of the factory: ${CLI} skills use ${USE_USAGE}`,
        twice: `${CLI} skills use takes --repository once.`,
      },
      factoryFlag('skills use', USE_USAGE),
    ],
  ),
  check: (args: Args) =>
    typeof args.factory !== 'string'
      ? `${CLI} skills use names the factory with --factory: ${CLI} skills use ${USE_USAGE}.`
      : (SKILL_GETS as readonly unknown[]).includes(args.gets)
        ? null
        : `${CLI} skills use takes who gets the skill with --gets, ${SKILL_GETS.join(', ')}: ${CLI} skills use ${USE_USAGE}.`,
  writes: true,
  class: 'ask',
  only: { side: 'cli', why: "the api serves it as the SkillUse's `put` of `objects`' Api" },
} as const satisfies CommandWords;

/** `nemia skills drop <name> --factory <factory>`: a factory's row of a skill forgotten. */
export const SKILLS_DROP_WORDS = {
  name: 'skills drop',
  served: [{ endpoint: 'skilluses.delete', tool: false }],
  port: { through: 'delete' },
  usage: DROP_USAGE,
  help: [
    "forget a factory's row of a skill: an added skill leaves its list, and a",
    'skill of its folders goes back to its starting value',
  ],
  spec: writerSpec('skills drop', DROP_USAGE, [{ key: 'name', takes: 'required', kind: 'name' }], [factoryFlag('skills drop', DROP_USAGE)]),
  check: (args: Args) =>
    typeof args.factory === 'string' ? null : `${CLI} skills drop names the factory with --factory: ${CLI} skills drop ${DROP_USAGE}.`,
  writes: true,
  class: 'ask',
  only: { side: 'cli', why: "the api serves it as the SkillUse's `delete` of `objects`' Api" },
} as const satisfies CommandWords;
