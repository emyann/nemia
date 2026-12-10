/**
 * The Setup page's own judgements, pure: the readiness read's pieces in the order of its areas, whether the first visit asks
 * which harness to activate and the harnesses it offers, which harness is being activated and how far it got, what a fix's
 * output shows as links and as its code, the answers a fix asks for, the name a browser pairs under, and the first-visit
 * link a page's address carries.
 */
import { JOB_PHASE_MEANS, READINESS_AREAS, type ReadinessArea, type ReadinessFix, type ReadinessPiece } from 'objects';
import type { HarnessAsked } from '../../contracts/harness-ask.contract.ts';
import type { ActivationChoiceRead, HarnessActivationOf } from '../../contracts/harness-activation.contract.ts';

/** An area of the read, as a person reads its heading. */
export const AREA_WORDS: Record<ReadinessArea, string> = {
  harness: 'Harnesses',
  service: 'Service',
  bind: 'Address',
  machine: 'Machine',
  place: 'Places',
  workflow: 'Workflows',
  repository: 'Repositories',
  factory: 'Factories',
  release: 'Release',
  client: 'This client',
};

/**
 * The pieces of a read grouped by area, the areas in the order `objects` lists them (`READINESS_AREAS`) and each piece in the read's own
 * order; an area with none left out.
 * @param pieces The read's pieces, each with its area.
 */
export function piecesByArea<P extends { area: ReadinessArea }>(pieces: readonly P[]) {
  return READINESS_AREAS.map((area) => ({ area, pieces: pieces.filter((piece) => piece.area === area) })).filter(
    (group) => group.pieces.length > 0,
  );
}

/** A run of a fix's output: plain text, or a URL drawn as a link. */
type OutputPart = { kind: 'text'; text: string } | { kind: 'link'; text: string };

/** A web address in printed text: `http://` or `https://` up to the first space, quote or angle bracket. */
const URL_IN_TEXT = /https?:\/\/[^\s<>"'`]+/g;

/** What may end a sentence after a URL and is not the URL's: a full stop, a comma, a closing bracket or quote. */
const TRAILING = /[.,;:!?)\]}]+$/;

/**
 * `text` cut into its runs of plain text and its URLs, in order, each URL without the punctuation that closes the sentence it ends
 * (`see https://x.dev/a.` links `https://x.dev/a`). Joined back, the runs are `text` whole.
 * @param text A fix's printed output.
 */
export function linkedParts(text: string) {
  const parts: OutputPart[] = [];
  let at = 0;
  for (const match of text.matchAll(URL_IN_TEXT)) {
    const url = match[0].replace(TRAILING, '');
    if (url.length <= 'https://'.length) continue;
    if (match.index > at) parts.push({ kind: 'text', text: text.slice(at, match.index) });
    parts.push({ kind: 'link', text: url });
    at = match.index + url.length;
  }
  if (at < text.length) parts.push({ kind: 'text', text: text.slice(at) });
  return parts;
}

/**
 * The code a fix's output shows, by the pattern its need declares (`code`, a regular expression's source): the last match in `output`,
 * its first group where the pattern has one; none where nothing matches, no pattern is declared, or the pattern is no expression.
 * @param output The fix's printed output.
 * @param pattern The regular expression's source the need declares, or undefined where it declares none.
 */
export function codeIn(output: string, pattern: string | undefined) {
  if (pattern === undefined || pattern === '') return undefined;
  let expression: RegExp;
  try {
    expression = new RegExp(pattern, 'gm');
  } catch {
    return undefined;
  }
  let found: string | undefined;
  for (const match of output.matchAll(expression)) {
    const code = match[1] ?? match[0];
    if (code !== '') found = code;
  }
  return found;
}

/**
 * The answers a fix asks for, each name to what was typed; whether every one is given, trimmed.
 * @param asks The fix's asks, each by its name.
 * @param answers What was typed, by ask name.
 */
export const answered = (asks: readonly { name: string }[], answers: Readonly<Record<string, string>>) =>
  asks.every((ask) => (answers[ask.name] ?? '').trim() !== '');

/**
 * The answers a fix is started with: each ask's name to what was typed, trimmed.
 * @param asks The fix's asks, each by its name.
 * @param answers What was typed, by ask name.
 */
export const answersOf = (asks: readonly { name: string }[], answers: Readonly<Record<string, string>>) =>
  Object.fromEntries(asks.map((ask) => [ask.name, (answers[ask.name] ?? '').trim()]));

/**
 * The key a fix is started and said under: its piece's factory, workflow and name, and its index among the piece's fixes.
 * @param piece The piece the fix belongs to.
 * @param fix The fix.
 * @param i The fix's index among the piece's fixes, taken where the fix carries no index of its own.
 */
export const fixKeyOf = (piece: ReadinessPiece, fix: ReadinessFix, i: number) =>
  [piece.factory ?? '', piece.workflow ?? '', piece.name, String(fix.index ?? i)].join('/');

/**
 * What starts `fix` of `piece`, the `i`th of its fixes, with `answers` to its asks.
 * @param piece The piece the fix belongs to.
 * @param fix The fix to start.
 * @param i The fix's index among the piece's fixes, taken where the fix carries no index of its own.
 * @param answers What was typed, by ask name.
 */
export const startOf = (piece: ReadinessPiece, fix: ReadinessFix, i: number, answers: Readonly<Record<string, string>>) => ({
  need: piece.name,
  ...(piece.factory === undefined ? {} : { factory: piece.factory }),
  ...(piece.workflow === undefined ? {} : { workflow: piece.workflow }),
  index: fix.index ?? i,
  ...(fix.asks?.length ? { answers: answersOf(fix.asks, answers) } : {}),
});

/**
 * The fixes a piece offers as the list draws them: a piece in place only what takes it away (`removes`, a harness deactivated), any
 * other every fix but that, and a fix of kind `signs-in` always, each with its index among the piece's fixes.
 * @param piece The read's piece whose fixes are drawn.
 */
export const shownFixes = (piece: ReadinessPiece) =>
  piece.fixes.flatMap((fix, i) => (fix.kind === 'signs-in' || (fix.kind === 'removes') === (piece.state === 'met') ? [{ fix, i }] : []));

/** The browsers a pairing's name says, by the mark each puts in its user agent, the more particular first. */
const BROWSERS: ReadonlyArray<readonly [RegExp, string]> = [
  [/Edg\//, 'edge'],
  [/OPR\//, 'opera'],
  [/Firefox\//, 'firefox'],
  [/Chrome\//, 'chrome'],
  [/Safari\//, 'safari'],
];

/**
 * The client name a browser pairs under, `board-<browser>`, the name of the token its claim mints; `board` for one unknown.
 * @param userAgent The browser's user agent string.
 */
export function clientNameOf(userAgent: string) {
  const browser = BROWSERS.find(([mark]) => mark.test(userAgent))?.[1];
  return browser === undefined ? 'board' : `board-${browser}`;
}

/** The query key a first-visit link carries its secret in (`<base>/?link=<secret>`). */
const LINK_KEY = 'link';

/**
 * The secret of the first-visit link `href` carries, none where it carries none.
 * @param href The page's whole address.
 */
export function linkSecretOf(href: string) {
  const secret = new URL(href).searchParams.get(LINK_KEY);
  return secret === null || secret === '' ? undefined : secret;
}

/**
 * `href` without its first-visit link, as the address bar shows it after: its path, its other keys and its hash kept.
 * @param href The page's whole address.
 */
export function withoutLink(href: string) {
  const url = new URL(href);
  url.searchParams.delete(LINK_KEY);
  return `${url.pathname}${url.search}${url.hash}`;
}

/**
 * Whether the Setup page asks which harness to activate: while no harness's install piece is in place on the server and the person has
 * not skipped the question in this browser (`skipped`). Read from the read as it is now, so a harness activated from the shell takes the
 * question away. Proved by `contracts/harness-ask.contract.ts`.
 * @param pieces The readiness read's pieces.
 * @param skipped Whether the person skipped the question in this browser.
 */
export const harnessAsked: HarnessAsked = (pieces, skipped) =>
  !skipped && !pieces.some((p) => p.harness !== undefined && p.harness.part === 'install' && p.state === 'met');

/** A harness the read declares, as the question offers it: its name, as the read says it, its install piece and its sign-in piece. */
export type HarnessChoiceRow<P> = { name: string; install: P; signIn?: P };

/**
 * The harnesses the read declares, one row each in the order the read first names it, each with its install piece and its sign-in
 * piece (`harness.part`); a piece of no harness is left out, and so is a harness the read gives no install piece, which nothing activates.
 * @param pieces The readiness read's pieces.
 */
export function harnessChoices<P extends { harness?: { name: string; part: 'install' | 'sign-in' } }>(pieces: readonly P[]) {
  const names = [...new Set(pieces.flatMap((p) => (p.harness === undefined ? [] : [p.harness.name])))];
  return names.flatMap((name) => {
    const of = (part: 'install' | 'sign-in') => pieces.find((p) => p.harness?.name === name && p.harness.part === part);
    const install = of('install');
    const signIn = of('sign-in');
    return install === undefined ? [] : [{ name, install, ...(signIn === undefined ? {} : { signIn }) }];
  });
}

/**
 * How far `c`'s activation got, from the install the server last started of it: at work (`installing`), ended with the harness still
 * not installed (`failed`), or installed by it and not yet signed in (`installed`); none where no install was started, or it is installed
 * and signed in.
 * @param c The harness, as the read declares it.
 */
const stageOf = (c: ActivationChoiceRead) => {
  const phase = c.install.lastInstall?.phase;
  if (phase === undefined) return undefined;
  if (JOB_PHASE_MEANS[phase].atWork) return 'installing';
  if (c.install.state !== 'met') return 'failed';
  return c.signIn?.state === 'met' ? undefined : 'installed';
};

/**
 * Which harness is shown as being activated and how far it got: the first the read names whose install is at work, else the first whose
 * last install failed and is still not installed, else the first installed by its last install and not yet signed in; none where no
 * install was started. Read from the readiness read alone, so a reload, a second browser or an install started at the shell reads the
 * same. Proved by `contracts/harness-activation.contract.ts`.
 * @param choices The harnesses the read declares, each with its install piece, its last install and its sign-in piece.
 */
export const harnessActivation: HarnessActivationOf = (choices) => {
  for (const stage of ['installing', 'failed', 'installed'] as const) {
    const found = choices.find((c) => stageOf(c) === stage);
    if (found !== undefined) return { name: found.name, stage };
  }
  return undefined;
};
