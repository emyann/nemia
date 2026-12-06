/**
 * The board's words for Nemia, the store's own agent, off what the api answers of her (`NemiaStatus`). Pure. Her session's state is the one
 * word the api serves (`NemiaStatus.state`), said through a table, and never judged from other fields or from the runtime's phase, which
 * is shown as it came.
 */
import type { NemiaState } from 'objects';
import type { Hue } from './meaning.ts';
import type { NemiaBinding, NemiaStatus, Spend } from './api/nemia.ts';
import type { NemiaTurnOn, TurnOnRole } from '../../contracts/nemia-turn-on.contract.ts';
import { dollars } from './money.ts';
import type { Presence } from './presence.ts';

/**
 * Each state of her session in the board's own word, as a card's tag says it (`CARD_WORDS`): the word, a sentence for its hover, the
 * hue its tag is drawn in, and whether the page offers a fresh session (`restart`). Total over the machine's states, so a state added
 * to it fails the board's typecheck until it is said here.
 */
export const NEMIA_STATE_WORDS: Record<NemiaState, { word: string; title: string; hue: Hue; restart: boolean }> = {
  resting: {
    word: 'resting',
    title: 'No session of hers is open and nobody wants her: a message in her chat starts one.',
    hue: 'grey',
    restart: false,
  },
  due: {
    word: 'starting',
    title: 'Wanted, and not filed yet: the keeper files her session at its next beat.',
    hue: 'grey',
    restart: false,
  },
  untrusted: {
    word: 'untrusted',
    title: 'Wanted, but not filed: the keeper could not trust her folder.',
    hue: 'failure',
    restart: false,
  },
  unkept: {
    word: 'stuck',
    title: 'Wanted, but the keeper could not start her session. It tries again every few seconds.',
    hue: 'failure',
    restart: false,
  },
  filed: { word: 'starting', title: 'Filed: her session is starting.', hue: 'grey', restart: false },
  kept: { word: 'working', title: 'Her session is open and the keeper keeps her.', hue: 'alive', restart: false },
  talking: { word: 'talking', title: 'Her session is open for your conversation.', hue: 'alive', restart: false },
  leaving: { word: 'stopping', title: 'The keeper put her session to rest, and it is not settled yet.', hue: 'grey', restart: false },
  stopped: {
    word: 'stopped',
    title: 'Stopped from outside: your next message starts her again.',
    hue: 'grey',
    restart: true,
  },
};

/** What the page says while her open session runs an older definition than the one built into Nemia. */
export const OUTDATED_WORDS =
  'Her session runs an older definition than the one built into Nemia. The keeper restarts it with the new one, keeping your conversation, once nothing waits on her.';

/** The roles a person binds her to, as the board says them: `edit` acts and asks, `admin` also answers under the rules she confirmed. */
export const TURN_ON_ROLES = ['edit', 'admin'] as const satisfies readonly TurnOnRole[];

/** Each role she may be bound to, as the board says it. */
const ROLE_WORDS: Record<TurnOnRole, string> = { edit: 'Edit', admin: 'Admin' };

/**
 * A role as the board says it.
 * @param role The role to say.
 */
export const roleWord = (role: TurnOnRole) => ROLE_WORDS[role];

/**
 * What she does where she holds `role`, in a sentence.
 * @param role The role a binding gives her.
 */
export const roleLine = (role: TurnOnRole) =>
  role === 'edit' ? 'Edit: she works and asks you.' : 'Admin: she also answers under your rules.';

/**
 * Whether a binding's role is one of the two she is turned on with.
 * @param role The role a binding names.
 */
export const isTurnOnRole = (role: string): role is TurnOnRole => TURN_ON_ROLES.some((each) => each === role);

/**
 * What a press of Turn on writes (`contracts/nemia-turn-on.contract.ts`): one binding of the role to each factory chosen, once each, and
 * nothing where none is chosen.
 * @param chosen The factories the person chose, in the order chosen.
 * @param role The role the person chose.
 */
export const nemiaTurnOn: NemiaTurnOn = (chosen, role) => {
  const factories = [...new Set(chosen)];
  return factories.length === 0 ? { kind: 'none-chosen' } : { kind: 'write', bindings: factories.map((factory) => ({ factory, role })) };
};

/**
 * Her widest role among her bindings as the board says it: `Admin`, else `Edit`, else the first
 * binding's own role name, `Off` while none names her.
 * @param bindings The bindings that name her.
 */
export const roleWordOf = (bindings: readonly NemiaBinding[]) => {
  if (bindings.some((b) => b.role === 'admin')) return 'Admin';
  if (bindings.some((b) => b.role === 'edit')) return 'Edit';
  return bindings[0]?.role ?? 'Off';
};

/**
 * The word under her name in the sidebar: her widest role among her bindings and whether her session is up, down or resting, as `Edit ·
 * up`;
 * `Off` while no binding names her. The sidebar draws it in capitals.
 * @param bindings The bindings that name her.
 * @param presence Her presence, whose `down` and `resting` say her session.
 */
export const herLine = (bindings: readonly NemiaBinding[], presence: Pick<Presence, 'down' | 'resting'>) => {
  const role = roleWordOf(bindings);
  return `${role} · ${presence.down ? 'down' : presence.resting ? 'resting' : 'up'}`;
};

/**
 * What her sessions cost, as her status line says it (`status.ts` in the orchestrator): each counted as it ends, her open one not yet.
 * A copy that stays: `GET /api/nemia` answers the spend's facts (`objects`' `NemiaStatus.spend`), not the line, and the board says the
 * dollars in its own money words (`dollars`).
 */
export const spendWords = ({ usd, measured, unmeasured }: Spend) =>
  `Spent ${dollars(usd)} over ${measured} session${measured === 1 ? '' : 's'} ended${unmeasured ? `, ${unmeasured} not measured` : ''}; her open one counts once it ends.`;

/** How a fact she keeps is pruned: by asking her, since her session alone writes her memory. */
export const PRUNE_WORDS =
  'She keeps these facts herself, and the board only reads them. To have her forget one, or correct it, ask her to in her session.';

/**
 * The one line under her name in her chat's header, off what the api answers of her and where she is (`presence`): `Stuck`
 * while her session is not up and the api says why no message starts it, `Down` while it is not up and nothing says why (before the first
 * read, or her chat unread), `Resting` where one would, `Answering` while a turn is in progress, else
 * `Up: her session runs`, each followed by what her sessions cost where the api counted it. The cost is what her ended sessions cost, whole
 * (`spendWords`, which the header carries as its title), never a day's: nothing the board reads counts a day of hers.
 * @param nemia What the api answers of her, or undefined while it is unread.
 * @param presence Where she is: down, answering, or with a message not sent.
 */
export function chatHeaderLine(nemia: NemiaStatus | undefined, presence: Presence) {
  const spent = nemia?.spend ? ` · ${dollars(nemia.spend.usd)}` : '';
  if (presence.down) return `${presence.cannotStart === null ? 'Down' : 'Stuck'}${spent}`;
  if (presence.resting) return `Resting${spent}`;
  if (presence.answering) return `Answering${spent}`;
  return `Up: her session runs${spent}`;
}

/**
 * What her chat's composer invites, by where she is: while this browser keeps a message the api did not take, the message above acted
 * on where the api answered and refused it (`refused`), and the daemon waited on where nothing answered; her
 * reading it later while she is down, their message waking her while she rests, their own words while one question of hers waits on them,
 * drawn as the form and answered by what they write (`asking`, `askInWords`, the canvas's board 7), the
 * next one or her turn stopped while she answers, else what she is for.
 * @param presence Where she is: down, answering, or with a message not sent.
 * @param asking Whether one question of hers waits on the person; false by default.
 * @param refused Whether the api answered and refused the message this browser keeps; false by default.
 */
export function composerWords(presence: Presence, asking = false, refused = false) {
  if (presence.notSent) return refused ? 'Send again, edit or discard the message above' : 'Waiting for the daemon';
  if (presence.down) return 'Write now; she reads it when she is up';
  if (presence.resting) return 'Write to her; your message wakes her';
  if (asking) return 'Or answer in your own words';
  if (presence.answering) return 'She is answering. Write the next one, or stop her';
  return 'Tell Nemia what to do, or ask';
}

/**
 * What the composer's button is, by where she is: the stop while she answers, since a turn of hers can be ended without ending her
 * session; the send otherwise, and while this browser keeps a message the api would not take, where nothing of hers can be reached at
 * all.
 * @param presence Where she is: answering, or with a message not sent.
 */
export const composerButton = (presence: Presence) => (presence.answering && !presence.notSent ? 'stop' : 'send');
