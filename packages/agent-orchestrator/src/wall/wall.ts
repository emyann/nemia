/**
 * The machine's wall as this store judges it: whether its sessions may start (`wallNeedState`), who may let them run with no wall
 * (`bareChange`) and whether an upgrade goes on (`carryVerdict`), each proved (`contracts/bare.contract.ts`), and the words a run, a read
 * and an upgrade say of it. Pure: the engine reads the machine (`Engine.wall`), and the person's word is a file (`bare.store.ts`).
 */
import { type BareAllowed, type Wall, WALL_NEED } from 'objects';
import type { BareChangeOf, CarryVerdictOf, WallNeedState } from '../../contracts/bare.contract.ts';
import type { NeedRead } from '../../contracts/needs.contract.ts';

/** What the engine says of the machine (`Engine.wall`): it walls its sessions, or what it lacks and each command that mends it. */
type MachineRead =
  | { readonly kind: 'walls' }
  | {
      readonly kind: 'missing';
      readonly why: string;
      readonly fixes: readonly { readonly message: string; readonly command: string }[];
    };

/** The command a person types to let every session of the store run with no wall. */
export const ALLOW_LINE = 'nemia bare allow';

/**
 * What the need `wall` reads: met where the machine walls its sessions or a person allowed bare, missing otherwise.
 * @param wall What the engine says of the machine.
 * @param bareAllowed Whether a person's word that sessions run bare stands on the store.
 */
export const wallNeedState: WallNeedState = (wall, bareAllowed) => (wall === 'walls' || bareAllowed ? 'met' : 'missing');

/**
 * Whether a caller may allow bare or take it back: a user, and never an agent, whatever its roles grant.
 * @param caller Whether a user or an agent calls.
 */
export const bareChange: BareChangeOf = (caller) => (caller === 'user' ? 'changes' : 'PersonOnly');

/**
 * Whether an upgrade's carry lets it go on: refused once where the new release would hold every run, so its person reads what to do first.
 * @param need What the need `wall` reads on this machine now.
 * @param warned Whether a carry refused for it already.
 */
export const carryVerdict: CarryVerdictOf = (need, warned) => (need === 'missing' && !warned ? 'warns' : 'goes');

/**
 * The machine's wall and the person's word as the api serves them and `nemia bare` prints them.
 * @param read What the engine, or the runtime where there is no engine, says of the machine.
 * @param bare The person's word, or undefined where none stands.
 */
export const wallServed = (read: MachineRead, bare: BareAllowed | undefined) =>
  ({
    state: read.kind,
    message: read.kind === 'walls' ? 'every session runs inside the wall' : read.why,
    fixes: read.kind === 'walls' ? [] : read.fixes.map(({ message, command }) => ({ message, command })),
    bare: bare ?? null,
  }) satisfies Wall as Wall;

/**
 * A command as one line a person types: itself, or, where it has several lines, those lines quoted and handed to `sh`.
 */
const inOneLine = (command: string) =>
  command.includes('\n')
    ? `printf '%s\\n' ${command
        .split('\n')
        .map((line) => `'${line.replaceAll("'", () => "'\\''")}'`)
        .join(' ')} | sh`
    : command;

/** What puts the wall in place, in a run's listing: the first command that mends the machine, and the person's other way out. */
const fixOf = ({ fixes }: Wall) => {
  const first = fixes[0]?.command;
  return first === undefined
    ? `${ALLOW_LINE}, which runs every session with no wall`
    : `${first.includes('\n') ? 'type the lines `nemia bare` shows' : first} (nemia doctor lists every command), or ${ALLOW_LINE}, which runs every session with no wall`;
};

/**
 * The need `wall` as the pass hands it to a run: of every session, so it holds a run already begun too.
 * @param wall The machine's wall and the person's word (`wallServed`).
 */
export const wallHeld = (wall: Wall) => ({
  ...({ name: WALL_NEED, state: wallNeedState(wall.state, wall.bare !== null), everySession: true } satisfies NeedRead),
  message: wall.message,
  fix: fixOf(wall),
});

/**
 * Who allowed bare and since when, as the doctor and the daemon's log say it. Its input is the person's word that stands.
 */
const bareWords = ({ at, by, why }: BareAllowed) =>
  `${by || 'someone its file no longer names'} allowed it${at ? ` ${at}` : ''}${why ? `: ${why}` : ''}`;

/**
 * What the daemon warns of while its sessions run with no wall, or undefined where they are walled or held.
 * @param wall The machine's wall and the person's word (`wallServed`).
 */
export const bareWarning = (wall: Wall) =>
  wall.state === 'missing' && wall.bare !== null
    ? `sessions run with no wall: this machine cannot make one, and ${bareWords(wall.bare)}. nemia bare says what to install; nemia bare off takes it back`
    : undefined;

/**
 * What an upgrade is refused with, once, in one line: what this machine lacks and its commands; then the way on with no wall, each command
 * in its order and what it costs. Each command is given whole, never as what another verb prints: the reader's `nemia` is still the older
 * release's.
 * @param wall The machine's wall, which it cannot make.
 */
export const carryWords = (wall: Wall) =>
  [
    'this release starts a session only inside a wall, and this machine cannot make one, so every run would wait.',
    wall.message,
    ...wall.fixes.map((f) => `To ${f.message}: \`${inOneLine(f.command)}\`.`),
    'Do that, then type the upgrade again.',
    'Or go on with no wall, in this order:',
    '(1) `nemia pause`: nothing new starts, and each session parks when its tool call ends;',
    '(2) `nemia upgrade`, typed as you just typed it, which now goes on: the daemon restarts, and nothing runs yet;',
    `(3) \`${ALLOW_LINE}\`: every session of this store can then read and write all that your user can;`,
    '(4) `nemia resume`: the parked sessions and the runs go on.',
    'The upgrade typed again with neither leaves every run waiting, and a session it parks ends unstartable, for you to retry.',
  ].join(' ');
