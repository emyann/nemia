/**
 * What a commit signed by gpg needs outside the machine's wall (`wall.ts`): its key agent. A git behind the wall reaches an agent that
 * runs, and gpg, which starts one where none does, cannot make its socket in a home it may not write.
 */
import { gitSays, printed } from './git.ts';

/**
 * Has gpg's agent started, bare, where the person has a commit in `cwd` signed with gpg or gpgsm: before each command that may commit.
 * Where it does not start, git is asked all the same, and says why it cannot sign.
 * @param cwd The folder the commit is made in.
 */
export function* agentStarted(cwd: string) {
  if ((yield* gitSays(cwd, ['config', '--type=bool', '--get', 'commit.gpgSign'])) !== 'true') return;
  if ((yield* gitSays(cwd, ['config', '--get', 'gpg.format'])) === 'ssh') return;
  try {
    yield* printed({ cmd: 'gpgconf', cwd, args: ['--launch', 'gpg-agent'] });
  } catch {
    return;
  }
}
