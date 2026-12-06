/**
 * The standing tokens: `nemia token add <name> --user <user> [--expires <when>]` (`tokens.mint`), a token minted for a user and printed
 * once, with the header a client sends it in; `nemia token ls` (`tokens.list`), the tokens by name, with the user each signs in and its
 * roles, never a token; and `nemia token rm <name>` (`tokens.retire`), one retired. The api takes each from the owner's token alone.
 */
import { type Args, expiresAtOf, type Token, TOKEN_ADD_WORDS, TOKEN_LS_WORDS, TOKEN_RM_WORDS } from 'objects';
import { asked } from '../../objects.ts';
import { said, textArg } from '../requests.ts';

/** What `t` signs in, in a few words: `for <user>`, with the roles bound to the user and who minted it. */
const forUser = (t: Token) =>
  `for ${t.user}${t.userRoles.length === 0 ? ', holding no role' : `, holding ${t.userRoles.map((role) => (role.namespace === undefined ? role.name : `${role.name} in ${role.namespace}`)).join(', ')}`}, minted by ${t.mintedBy}`;

/** When `t` expires, in a few words: `never expires`, `expires <time>` or `expired <time>`, by the api's own judgement of it. */
const expiryWords = (t: Token) => (t.expiresAt === undefined ? 'never expires' : `${t.expired ? 'expired' : 'expires'} ${t.expiresAt}`);

/**
 * `nemia token add`'s runner: the token, shown this once, and the header it is sent in.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function tokenAdd(args: Args) {
  const name = textArg(args, 'name') ?? '';
  const user = textArg(args, 'user') ?? '';
  const expiresAt = expiresAtOf(textArg(args, 'expires') ?? 'never', new Date());
  const payload = { name, user, ...(expiresAt === null || expiresAt === undefined ? {} : { expiresAt }) };
  const minted = await asked(TOKEN_ADD_WORDS.name, (c) => c.tokens.mint({ payload }));
  said([
    `token ${minted.name} minted, ${forUser(minted)}, ${expiryWords(minted)} — shown this once, the store keeps only its digest:`,
    minted.token,
    'send it as the header:',
    `Authorization: Bearer ${minted.token}`,
    `to <api>/mcp, the MCP port, or to the api; nemia token rm ${minted.name} retires it`,
  ]);
  return 0;
}

/** `nemia token ls`' runner: a line a token, or that none is kept. */
export async function tokenLs() {
  const { tokens } = await asked(TOKEN_LS_WORDS.name, (c) => c.tokens.list());
  said(
    tokens.length
      ? tokens.map((t) => `${t.name}  ${forUser(t)}  minted ${t.createdAt}, ${expiryWords(t)}`)
      : ['no token is kept: nemia token add <name> --user <user> mints one'],
  );
  return 0;
}
/**
 * `nemia token rm`'s runner: the token retired.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function tokenRm(args: Args) {
  const name = textArg(args, 'name') ?? '';
  const t = await asked(TOKEN_RM_WORDS.name, (c) => c.tokens.retire({ params: { name } }));
  said([`token ${t.name} retired: a request presenting it is refused from now on`]);
  return 0;
}
