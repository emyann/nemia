/**
 * Nemia's status: `nemia status` (`nemia.status`), where she is and each binding that names her. Who may speak in her chat is no list of
 * names any more: an agent speaks with a token of its own (`RETIRED_COMMANDS`).
 */
import { type Args, NemiaStatus, STATUS_WORDS, type NemiaState } from 'objects';
import { asked } from '../../objects.ts';
import { said } from '../requests.ts';

/** Where Nemia is, as the api answers it. */
type Status = typeof NemiaStatus.Type;

/** A binding that names her, as `nemia status` says it. */
type BindingRow = Status['bindings'][number];

/** Dollars as a person reads them: `$0.42`, and three figures under a cent. */
const dollars = (usd: number) => `$${usd > 0 && usd < 0.01 ? Number(usd.toPrecision(3)) : usd.toFixed(2)}`;

/** A binding in words: where it is, its name and the role it gives her. */
const bindingWords = (row: BindingRow) =>
  `${row.factory === null ? 'every factory' : row.factory}: ${row.role} (${row.factory === null ? 'ClusterRoleBinding' : 'RoleBinding'} ${row.binding})`;

/** What her sessions cost, as `nemia status` says it: each counted as it ends, her open one not yet. */
const spendLine = ({ usd, measured, unmeasured }: NonNullable<Status['spend']>) =>
  `spent ${dollars(usd)} over ${measured} session${measured === 1 ? '' : 's'} ended${unmeasured ? `, ${unmeasured} not measured` : ''}; her open one counts once it ends`;

/** What `nemia status` prints of the keeper's trust of her folder refused: its words, which name the fix. */
const untrustedLine = (untrusted: string) => `her folder could not be trusted, so her session is not filed: ${untrusted}`;

/** What `nemia status` prints of the keeper's last beat failing: since when, and the refusal's words. */
const unkeptLine = ({ message, since }: NonNullable<Status['unkept']>) => `the keeper could not keep her since ${since}: ${message}`;

/** What `nemia status` says of each state she can be in, after `she is <state>:`. */
const STATE_LINES: Record<NemiaState, string> = {
  resting: 'no task of hers is open and nobody wants her; a message in her chat wakes her',
  due: 'she is wanted and no task is open; the keeper files her at its next beat (nemia up, or the api, keeps her)',
  untrusted: 'she is wanted, but her folder is not trusted, so the keeper cannot file her',
  unkept: 'she is wanted, but the keeper could not file her at its last beat; it tries again at each beat',
  filed: 'her task is filed and not yet subscribed as hers',
  kept: 'her task is open and the keeper keeps her',
  talking: 'her task is open, in conversation with you',
  leaving: 'the keeper put her task to rest, and it has not settled yet',
  stopped: 'it was stopped from outside and is not filed again: your next message in her chat starts a fresh one',
};

/** Her session's line: her task and its phase, once her task is filed. */
const sessionLines = (data: Status) => (data.task === null || data.phase === null ? [] : [`her session ${data.task}: ${data.phase}`]);

/**
 * What `nemia status` prints of where she is.
 * @param data Where she is, as the api answers it: the bindings that name her, her session, why her folder could not be trusted, spend,
 * where she is as one state, reach and allows.
 */
export function statusLines(data: Status) {
  const head = data.bindings.length
    ? 'Nemia is bound:'
    : 'Nemia is bound nowhere: no binding names her, so the keeper keeps no session (nemia apply -f binding.yaml -n <factory>)';
  const bound = data.bindings.map((row) => `  ${bindingWords(row)}`);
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
  return [head, ...bound, ...sessionLines(data), ...trust, ...unkept, ...spent, ...state, ...reach, ...allows];
}

/**
 * `nemia status`'s runner: where she is, and each binding that names her.
 * @param _args The words typed after the command's name, parsed against its words (`parseArgv`).
 */
export async function status(_args: Args) {
  const data = await asked(STATUS_WORDS.name, (c) => c.nemia.status());
  said(statusLines(data));
  return 0;
}
