/**
 * The board's words for Nemia, the store's own agent, off what the api answers of her (`NemiaStatus`). Pure. Her session's state is the one
 * word the api serves (`NemiaStatus.state`), said through a table, and never judged from other fields or from the runtime's phase, which
 * is shown as it came.
 */
import type { NemiaState } from 'objects';
import type { Hue } from 'ui/facts/meaning';
import type { NemiaBinding, NemiaStatus, Spend } from './api/nemia.ts';
import type { NemiaTurnOn, TurnOnRole } from '../../contracts/nemia-turn-on.contract.ts';
import { dollars } from 'ui/facts/money';
import type { Presence } from './presence.ts';

/**
 * Each state of her session in the board's own word, as a card's tag says it (`CARD_WORDS`): the word, a sentence for its hover, the
 * hue its tag is drawn in. Total over the machine's states, so a state added
 * to it fails the board's typecheck until it is said here.
 */
export const NEMIA_STATE_WORDS: Record<NemiaState, { word: string; title: string; hue: Hue }> = {
  resting: {
    word: 'resting',
    title: 'No session; a message starts one.',
    hue: 'grey',
  },
  due: {
    word: 'starting',
    title: 'Wanted; the keeper files it next beat.',
    hue: 'grey',
  },
  untrusted: {
    word: 'untrusted',
    title: 'The keeper could not trust her folder.',
    hue: 'failure',
  },
  unkept: {
    word: 'stuck',
    title: 'The keeper could not start her session; it retries.',
    hue: 'failure',
  },
  filed: { word: 'starting', title: 'Her session is starting.', hue: 'grey' },
  kept: { word: 'working', title: 'Her session is open.', hue: 'alive' },
  talking: { word: 'talking', title: 'Open for your conversation.', hue: 'alive' },
  leaving: { word: 'stopping', title: 'Put to rest; not settled yet.', hue: 'grey' },
  stopped: {
    word: 'stopped',
    title: 'Stopped from outside; a message starts her again.',
    hue: 'grey',
  },
};

/** What the page says while her open session runs an older definition than the one built into Nemia. */
export const OUTDATED_WORDS = 'Outdated: restarts once nothing waits on her.';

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
  `${dollars(usd)} over ${measured} ended session${measured === 1 ? '' : 's'}${unmeasured ? `, ${unmeasured} not measured` : ''}`;

/** How a fact she keeps is pruned: by asking her, since her session alone writes her memory. */
export const PRUNE_WORDS = 'Ask her to forget or correct one.';

/**
 * The one line under her name in her chat's header, off what the api answers of her and where she is (`presence`): `Stuck`
 * while her session is not up and the api says why no message starts it, `Down` while it is not up and nothing says why (her chat
 * could not be read), `Reading…` before the first read, `Resting` where one would, `Answering` while a turn is in progress, else
 * `Up`, each followed by what her sessions cost where the api counted it. The cost is what her ended sessions cost, whole
 * (`spendWords`, which the header carries as its title), never a day's: nothing the board reads counts a day of hers.
 * @param nemia What the api answers of her, or undefined while it is unread.
 * @param presence Where she is: down, answering, or with a message not sent.
 * @param reading Whether her chat is still being read for the first time, when nothing says yet where she is; false by default.
 */
export function chatHeaderLine(nemia: NemiaStatus | undefined, presence: Presence, reading = false) {
  const spent = nemia?.spend ? ` · ${dollars(nemia.spend.usd)}` : '';
  if (reading) return `Reading…${spent}`;
  if (presence.down) return `${presence.cannotStart === null ? 'Down' : 'Stuck'}${spent}`;
  if (presence.resting) return `Resting${spent}`;
  if (presence.answering) return `Answering${spent}`;
  return `Up${spent}`;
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
 * @param reading Whether her chat is still being read for the first time, when nothing says yet where she is; false by default.
 */
export function composerWords(presence: Presence, asking = false, refused = false, reading = false) {
  if (presence.notSent) return refused ? 'Send again, edit or discard the message above' : 'Waiting for the daemon';
  if (reading) return 'Ask Nemia';
  if (presence.down) return 'Write now; she reads it later';
  if (presence.resting) return 'Write to wake her';
  if (asking) return 'Or answer in your own words';
  if (presence.answering) return 'Write the next one, or stop her';
  return 'Ask Nemia';
}

/**
 * What the composer's button is, by where she is: the stop while she answers, since a turn of hers can be ended without ending her
 * session; the send otherwise, and while this browser keeps a message the api would not take, where nothing of hers can be reached at
 * all.
 * @param presence Where she is: answering, or with a message not sent.
 */
export const composerButton = (presence: Presence) => (presence.answering && !presence.notSent ? 'stop' : 'send');
