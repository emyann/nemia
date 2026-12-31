/** The words of `nemia exec`: one shell line run in a folder of a run, behind the wall its checks run behind. Pure. */
import type { Args, CommandWords } from './command.ts';
import { SECRET_NAME } from './secret.ts';

/** What the command takes after its name. */
const EXEC_USAGE =
  '<runId> [--workdir <folder>] [--timeout <seconds>] [--start-timeout <seconds>] [--memory-request <quantity>] [--secret <VAR>=<secret>/<key>]... <command line>';

/** The command's form, which each refusal ends on. */
const EXEC_SHAPE = `nemia exec ${EXEC_USAGE}`;

/** What a `--secret` is written as: a variable, a Secret and a key of it. */
const SECRET_GIVEN = /^([A-Za-z_][A-Za-z0-9_]*)=([^/]+)\/([^/]+)$/;

/**
 * The variable, the Secret and the key a `--secret` names, or undefined where it does not read as `<VAR>=<secret>/<key>`.
 * @param given The flag's value as typed.
 */
export const execSecretOf = (given: string) => {
  const [, as, name, key] = SECRET_GIVEN.exec(given) ?? [];
  if (as === undefined || name === undefined || key === undefined) return undefined;
  return SECRET_NAME.test(name) && SECRET_NAME.test(key) ? { as, name, key } : undefined;
};

/**
 * The refusal of `nemia exec` given no line to run, a folder that is not absolute, or a time, to run or to start in, that is no whole
 * number of seconds from 1, or a Secret that is not written `<VAR>=<secret>/<key>` or gives a variable twice; null where none is. A
 * memory request is the server's to read.
 * @param args The command line's arguments, by key.
 */
function execRefusal({ command, workdir, timeout, startTimeout, secrets }: Args) {
  for (const [flag, given] of [
    ['--timeout', timeout],
    ['--start-timeout', startTimeout],
  ] as const)
    if (typeof given === 'string' && !/^[1-9][0-9]*$/.test(given))
      return `${flag} takes a whole number of seconds from 1, and here it is ${given}: ${EXEC_SHAPE}.`;
  if (typeof workdir === 'string' && !workdir.startsWith('/'))
    return `--workdir takes an absolute path on the server, and here it is ${workdir}: ${EXEC_SHAPE}.`;
  const named = Array.isArray(secrets) ? secrets.map(String) : [];
  const unread = named.find((given) => execSecretOf(given) === undefined);
  if (unread !== undefined) return `--secret takes <VAR>=<secret>/<key>, and here it is ${unread}: ${EXEC_SHAPE}.`;
  const variables = named.map((given) => execSecretOf(given)?.as);
  const twice = variables.find((as, i) => variables.indexOf(as) !== i);
  if (twice !== undefined) return `--secret gives ${twice} twice, and a variable holds one value: ${EXEC_SHAPE}.`;
  if (typeof command !== 'string' || !command.trim()) return `nemia exec takes the line to run, quoted, after its flags: ${EXEC_SHAPE}.`;
  return null;
}

/** `nemia exec`: a run's code run for a caller that holds a sign-in and must not run it itself. */
export const EXEC_WORDS = {
  name: 'exec',
  served: [{ endpoint: 'runs.exec', tool: false }],
  usage: EXEC_USAGE,
  help: [
    "run one shell line in a folder of the run, behind the wall the run's checks run behind: it",
    'writes that folder and a cache of its own, reaches the network, and has no sign-in and an',
    'empty home. What it prints comes as it prints it, each stream on its own. For a person, and',
    "for a program of the run's factory that a role allows (create on runs/exec): a program runs",
    "on the host, so it never runs a branch's code itself.",
    "--workdir: the repository's own folder, a worktree of the run, or one of its repository cut",
    "elsewhere; left out, the run's first workspace. In the repository's own folder it only reads the",
    "repository's history: a line that commits runs in a worktree",
    '--timeout: the seconds it may run before it is ended; left out, as long as a check may',
    '--start-timeout: the seconds it may wait to start while the machine has no room: past them it',
    'is taken back, never run, and what it waited for is said; left out, as long as it takes. It',
    'goes ahead of every session that has not started, whenever it was asked',
    '--memory-request: the memory it asks of the machine, which it waits for (1Gi); left out, what a',
    'check asks (WF_CHECK_MEMORY_REQUEST)',
    "--secret: a variable the line is given the value of a key of a Secret of the run's factory as",
    '(GITHUB_TOKEN=github/token), as often as there are. A person names any key, a program only those',
    "its own env names. The code it runs is the run's branch's, and holds the value: give a token",
    'with few rights',
    "It exits with the line's own code, 75 when it was not started in its --start-timeout, 124 when",
    'it was ended past its time, and 125 when it did not run to an end otherwise: refused, the',
    'daemon out of reach, stopped or killed.',
    'Interrupted, it stops the line.',
  ],
  spec: {
    positionals: [
      { key: 'runId', takes: 'required', kind: 'name' },
      { key: 'command', takes: 'rest', kind: 'text' },
    ],
    flags: [
      {
        flag: '--workdir',
        kind: 'name',
        key: 'workdir',
        takes: `--workdir takes the folder to run in: ${EXEC_SHAPE}.`,
        twice: `nemia exec takes --workdir once: ${EXEC_SHAPE}.`,
      },
      {
        flag: '--timeout',
        kind: 'name',
        key: 'timeout',
        takes: `--timeout takes a whole number of seconds: ${EXEC_SHAPE}.`,
        twice: `nemia exec takes --timeout once: ${EXEC_SHAPE}.`,
      },
      {
        flag: '--start-timeout',
        kind: 'name',
        key: 'startTimeout',
        takes: `--start-timeout takes a whole number of seconds: ${EXEC_SHAPE}.`,
        twice: `nemia exec takes --start-timeout once: ${EXEC_SHAPE}.`,
      },
      {
        flag: '--memory-request',
        kind: 'name',
        key: 'memoryRequest',
        takes: `--memory-request takes a Kubernetes quantity, such as 1Gi: ${EXEC_SHAPE}.`,
        twice: `nemia exec takes --memory-request once: ${EXEC_SHAPE}.`,
      },
      {
        flag: '--secret',
        kind: 'name',
        key: 'secrets',
        many: true,
        takes: `--secret takes <VAR>=<secret>/<key>: ${EXEC_SHAPE}.`,
      },
    ],
    unknown: (arg) => `nemia exec does not take ${arg} before the line it runs: ${EXEC_SHAPE}.`,
    missing: `nemia exec takes the run, then the line to run: ${EXEC_SHAPE}.`,
  },
  check: execRefusal,
  writes: true,
  class: 'none',
  port: { off: "it is a person's or a program's alone, and a session runs its own commands in its workspace" },
} as const satisfies CommandWords;
