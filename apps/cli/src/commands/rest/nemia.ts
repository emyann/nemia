/**
 * Nemia's switch: `nemia level` (`nemia.level` bare, `nemia.setLevel` given a level, a raise or its end), where she is and each factory's
 * level. Who may speak in her chat is no list of names any more: an agent speaks with a token of its own (`RETIRED_COMMANDS`).
 */
import { type Args, DEFAULT_NAMESPACE, LEVEL_WORDS, LEVELS, levelWritten, NemiaLevel, type NemiaState } from 'objects';
import { asked } from '../../objects.ts';
import { said, switchArg, textArg } from '../requests.ts';

/** Where Nemia is, as the api answers it. */
type Level = typeof NemiaLevel.Type;

/** A factory's level, as `nemia level` says it. */
type FactoryRow = Level['factories'][number];

/** Dollars as a person reads them: `$0.42`, and three figures under a cent. */
const dollars = (usd: number) => `$${usd > 0 && usd < 0.01 ? Number(usd.toPrecision(3)) : usd.toFixed(2)}`;

/** A factory's level in words: its level, its raise and when it ends, and whose level it follows. */
const factoryWords = (row: FactoryRow) => {
  const whose =
    row.factory === DEFAULT_NAMESPACE ? "the store's level, for runs in no factory" : row.own === null ? "the store's" : 'its own';
  if (row.raise !== null) return `${row.factory}: ${row.level} until ${row.raise.until}, then ${row.default} (${whose})`;
  return `${row.factory}: ${row.level} (${whose})`;
};

/** What her sessions cost, as `nemia level` says it: each counted as it ends, her open one not yet. */
const spendLine = ({ usd, measured, unmeasured }: NonNullable<Level['spend']>) =>
  `spent ${dollars(usd)} over ${measured} session${measured === 1 ? '' : 's'} ended${unmeasured ? `, ${unmeasured} not measured` : ''}; her open one counts once it ends`;

/** What `nemia level` prints of the keeper's trust of her folder refused: its words, which name the fix. */
const untrustedLine = (untrusted: string) => `her folder could not be trusted, so her session is not filed: ${untrusted}`;

/** What `nemia level` prints of the keeper's last beat failing: since when, and the refusal's words. */
const unkeptLine = ({ message, since }: NonNullable<Level['unkept']>) => `the keeper could not keep her since ${since}: ${message}`;

/** What `nemia level` says of each state she can be in, after `she is <state>:`. */
const STATE_LINES: Record<NemiaState, string> = {
  resting: 'no task of hers is open and nobody wants her; a message in her chat wakes her',
  due: 'she is wanted and no task is open; the keeper files her at its next beat (nemia up, or the api, keeps her)',
  untrusted: 'she is wanted, but her folder is not trusted, so the keeper cannot file her',
  unkept: 'she is wanted, but the keeper could not file her at its last beat; it tries again at each beat',
  filed: 'her task is filed and not yet subscribed as hers',
  kept: 'her task is open and the keeper keeps her',
  talking: 'her task is open at manual, in conversation with you',
  leaving: 'the keeper put her task to rest, and it has not settled yet',
  stopped: 'it was stopped from outside and is not filed again: your next message in her chat, or a level set, starts a fresh one',
};

/** Her session's line: her task and its phase, once her task is filed. */
const sessionLines = (data: Level) => (data.task === null || data.phase === null ? [] : [`her session ${data.task}: ${data.phase}`]);

/**
 * What `nemia level` prints of where she is.
 * @param data Where she is, as the api answers it: the level, the factories, her session, why her folder could not be trusted, spend,
 * where she is as one state, reach and allows.
 */
export function levelLines(data: Level) {
  const head = `Nemia: the store at ${data.level}${data.since === null ? '' : ` since ${data.since}`}`;
  const factories = ['factories (a raise ends by itself, read as it passes):', ...data.factories.map((row) => `  ${factoryWords(row)}`)];
  const spent = data.spend === null ? [] : [spendLine(data.spend)];
  const state = [
    `she is ${data.state}: ${STATE_LINES[data.state]}`,
    ...(data.outdated
      ? ['her session runs an older definition than the one built in: the keeper files her again with it once nothing waits on her']
      : []),
  ];
  const trust = data.untrusted === null ? [] : [untrustedLine(data.untrusted)];
  const unkept = data.unkept === null ? [] : [unkeptLine(data.unkept)];
  const reach = data.reach.length ? ['reach her:', ...data.reach.map((line) => `  ${line}`)] : [];
  const allows = data.allows.length
    ? ['allowed at a prompt, beyond what is built in (her folder’s local settings):', ...data.allows.map((rule) => `  ${rule}`)]
    : [];
  return [head, ...factories, ...sessionLines(data), ...trust, ...unkept, ...spent, ...state, ...reach, ...allows];
}

/** A level by its word. */
type LevelWord = (typeof LEVELS)[number];

/** Whether `word` is a level: the words' check refuses any other before the runner. */
const isLevel = (word: string): word is LevelWord => (LEVELS as readonly string[]).includes(word);

/** The write `args` ask of a level, as the api's body takes it: the store's level, or a factory's, raised for a stretch or ended. */
const levelSet = (args: Args) => {
  const level = textArg(args, 'level');
  const factory = textArg(args, 'factory');
  const stretch = textArg(args, 'for');
  return {
    ...(level !== undefined && isLevel(level) ? { level } : {}),
    ...(factory === undefined ? {} : { factory }),
    ...(stretch === undefined ? {} : { for: stretch }),
    ...(switchArg(args, 'end') ? { end: true } : {}),
  };
};

/**
 * `nemia level`'s runner: bare, where she is; given a level, a raise or its end, that written, and where she is after.
 * @param args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function level(args: Args) {
  const data = await asked(LEVEL_WORDS.name, (c) => (levelWritten(args) ? c.nemia.setLevel({ payload: levelSet(args) }) : c.nemia.level()));
  said(levelLines(data));
  return 0;
}
