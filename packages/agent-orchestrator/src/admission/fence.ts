/**
 * Her fence, derived from the command table's classes (`CommandClass`): the calls she runs unasked, those asked of the person, and those
 * out of her reach (`nemiaFence`), and the prompts the person widened (`widened`). Pure: her task is filed with it (`nemiaSpec`), beside
 * the store's denies and her admission.
 */
import { agentClassOf, CLIENT_CLASSES, PROPOSED_INSTEAD, type CommandClass } from './class.ts';

/** An entry of the table as her fence reads it: its name and its class. */
type Entry = { readonly name: string; readonly class: CommandClass };

/** Her fence: the rules that let a call through unasked (`allow`), ask the person first (`ask`), and refuse it (`deny`). */
export type Fence = { allow: string[]; ask: string[]; deny: string[] };

/** The rule on a command typed bare, and with any words after it. */
const bare = (name: string) => `Bash(nemia ${name})`;
const any = (name: string) => `Bash(nemia ${name}:*)`;

/**
 * Her fence off `table`, each command by its class, a command the api alone serves too, as its name is the one the command line would
 * serve it by (`decide`, a verb of the command line's own):
 *
 * - a read, her own write and an answer to what waits on the person run unasked, bare and with any words. Admission asks an answer of the
 *   person where it answers what waits (`admissionOf`): a rule cannot read the run's state;
 * - a write classed `ask` asks, whatever follows;
 * - a write that reads under its dry-run flag (`readsUnder`) is allowed whole, bare and with any words: a rule cannot say a flag of its own
 *   (the harness checks deny, then ask, then allow, and a hook's allow lifts no ask rule, and a glob on the flag also matches the word
 *   hidden
 *   in another argument), so admission asks each call of it that is no dry run (`alwaysAsked`: the form is `asksAlways`, which
 *   `classBreaks`
 *   requires). Her task is always filed with her admission (`nemiaSpec`); a fence used without it would run these unasked;
 * - a command that reads bare runs unasked, and asks with each word or flag that sets: a word right after its name, a flag anywhere;
 * - a command out of her reach is denied, and so is each flag that writes a factory's definition by hand (`PROPOSED_INSTEAD`, a deny
 *   on the flag anywhere on the line), which she proposes;
 * - the client's own verbs (`CLIENT_CLASSES`), `nemia propose` and `nemia proposals approve|decline`, run unasked, and the library's
 *   writes, `nemia library add|rm`, ask;
 * - and any assignment before `nemia` is denied (`ASSIGNED`).
 *
 * An allow on a name covers the commands that extend it (`agents`, `agents write`), and their ask or deny stands over it: a harness asks
 * before it allows, and refuses before it asks.
 * @param table The command table, each entry with its name and its class.
 */
export function nemiaFence(table: readonly Entry[]) {
  const unasked = (name: string) => [bare(name), any(name)];
  const fence: Fence = { allow: [], ask: [], deny: [] };
  const seen = new Set<string>();
  for (const entry of [...table, ...CLIENT_CLASSES]) {
    const name = entry.name;
    if (seen.has(name)) continue;
    seen.add(name);
    const c = agentClassOf(entry);
    if (c === 'none') fence.deny.push(any(name));
    else if (c === 'ask') fence.ask.push(any(name));
    else if (typeof c === 'object' && 'readsUnder' in c) fence.allow.push(...unasked(name));
    else if (typeof c === 'object') {
      fence.allow.push(...unasked(name));
      const setting = c.setsBy.map((s) => (s.startsWith('-') ? `Bash(nemia ${name} *${s}*)` : `Bash(nemia ${name} ${s}:*)`));
      (c.sets === 'none' ? fence.deny : fence.ask).push(...setting);
    } else fence.allow.push(...unasked(name));
  }
  for (const row of PROPOSED_INSTEAD) fence.deny.push(...row.flags.map((flag) => `Bash(nemia ${row.name} *${flag}*)`));
  fence.deny.push(ASSIGNED);
  return fence;
}

/**
 * Any assignment before `nemia` on a line, an `=` anywhere before ` nemia`: an allow is matched with a leading assignment stripped, so
 * `WF_SESSION_TOKEN= nemia proposals approve <p>` would pass the allow of `nemia proposals approve` as the person, its token dropped.
 * The leading `*` reaches an assignment after another, or after a `nohup` or a `timeout`, as git's and gh's are denied on the agents.
 */
export const ASSIGNED = 'Bash(*=* nemia *)';

/**
 * `fence` with each prompt the person allowed by its own rule (`allows`, her folder's local settings) asked no more: an ask outranks an
 * allow wherever each is written, so the ask is taken out and the person's allow reaches the call. Only a prompt is widened: an answer
 * has no ask to take out and its admission asks over every allow, a deny stands over every allow, and a broader allow widens nothing.
 * @param fence Her fence, as `nemiaFence` derives it.
 * @param allows The rules the person allowed in her folder's local settings.
 */
export const widened = (fence: Fence, allows: readonly string[]) => ({
  ...fence,
  ask: fence.ask.filter((rule) => !allows.includes(rule)),
});
