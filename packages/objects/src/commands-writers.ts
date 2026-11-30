/**
 * What the spec of a command that names a place and an agent is built of (`agents run`). Pure.
 */
import { CLI, type Flag, type Positional, type Spec } from './command.ts';

/**
 * The spec of a command that takes a place and a name.
 * @param command The command's name, as a refusal says it.
 * @param usage The command's usage after its name, which ends a refusal.
 * @param positionals The positionals the command takes, in order.
 * @param flags The flags the command takes.
 */
export const writerSpec = (command: string, usage: string, positionals: readonly Positional[], flags: readonly Flag[]) =>
  ({
    positionals,
    flags,
    unknown: (arg) => `${CLI} ${command} takes no ${arg}: ${CLI} ${command} ${usage}`,
  }) satisfies Spec;
