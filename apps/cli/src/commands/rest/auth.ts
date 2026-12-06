/**
 * Who you are: `nemia auth whoami` (`auth.whoami`), the name and groups the api knows the token the command sends by, printed as
 * `kubectl auth whoami` prints them.
 */
import { AUTH_WHOAMI_WORDS } from 'objects';
import { asked } from '../../objects.ts';
import { said } from '../requests.ts';

/** `nemia auth whoami`'s runner: the username and the groups of the caller. */
export async function authWhoami() {
  const { status } = await asked(AUTH_WHOAMI_WORDS.name, (c) => c.auth.whoami());
  said([`Username  ${status.userInfo.username}`, `Groups    [${status.userInfo.groups.join(' ')}]`]);
  return 0;
}
