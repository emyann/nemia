/**
 * The words of `nemia condition`: a condition a check of a step waits on, written for the try the step is on, or, with no step named, the
 * answer to a duty of the run, each by a person or by a template's program (`WRITTEN_CONDITION_STATUSES`). Pure.
 */
import type { Args, CommandWords } from './command.ts';
import { NAMESPACE_FOUND, RUN_NAMED } from './commands-flags.ts';
import { isConditionLink, isConditionReason, isConditionSubject } from './condition-form.ts';
import { remediesTyped } from './remedy.ts';
import { CHECK_UNBLOCKS, WRITTEN_CONDITION_STATUSES } from './words.ts';

/** The command's form, which each refusal ends on. */
const CONDITION_SHAPE = `nemia condition <runId> [<step>] <name> --status ${WRITTEN_CONDITION_STATUSES.join('|')} [--message "<words>"] [--try <n>] [--reason <Code>] [--subject "<words>" [--link <url>]] [--unblock ${CHECK_UNBLOCKS.join('|')}] [--remedies '<json>']`;

/**
 * The refusal of what a line says its condition is about: a subject that is no short line, a link that is no web address or that has no
 * subject to open, or either on a duty, which has none; null where none is.
 * @param args The command line's arguments, by key.
 */
function aboutRefusal({ subject, link, condition }: Args) {
  if (typeof subject === 'string' && !isConditionSubject(subject))
    return `--subject takes one line of 1 to 64 characters with no space at either end: --subject "#12", in ${CONDITION_SHAPE}.`;
  if (typeof link === 'string' && !isConditionLink(link))
    return `--link takes a web address, http or https, and here it is ${link}: ${CONDITION_SHAPE}.`;
  if (typeof link === 'string' && typeof subject !== 'string')
    return `--link opens what --subject names, and no subject is given: add --subject "<words>", or leave --link out: ${CONDITION_SHAPE}.`;
  if (typeof subject === 'string' && condition === undefined)
    return `--subject says what a step's condition is about, and no step is named: name the step before the condition, or leave --subject and --link out: ${CONDITION_SHAPE}.`;
  return null;
}

/**
 * The refusal of `--remedies` with no step to unblock, beside a status that is not False, or that is no list of remedies; null where none
 * is. Whether each command they name may be run is the api's to refuse, which reads the commands table this one is of.
 * @param args The command line's arguments, by key.
 */
function remediesRefusal({ remedies, status, condition }: Args) {
  if (typeof remedies !== 'string') return null;
  if (condition === undefined)
    return `--remedies says the ways out of a step's check, and no step is named: name the step before the condition, or leave --remedies out: ${CONDITION_SHAPE}.`;
  if (status !== 'False')
    return `--remedies says the ways out of a False, and here the status is ${typeof status === 'string' ? status : 'left out'}: write --status False, or leave --remedies out: ${CONDITION_SHAPE}.`;
  if (remediesTyped(remedies) === undefined)
    return `--remedies takes a JSON list of ways out, each a name with its commands or a hint: --remedies '[{"name":"Check again","acts":[{"command":"retry","args":{"runId":{"value":"<runId>"},"step":{"value":"<step>"},"mode":{"value":"recheck"}}}]}]', in ${CONDITION_SHAPE}.`;
  return null;
}

/**
 * The refusal of `nemia condition` given no status, one that is none of `WRITTEN_CONDITION_STATUSES`, a try that is no whole number
 * from 1, an `--unblock` with no step to unblock, or what `remediesRefusal` or `aboutRefusal` refuses; null where none is.
 * @param args The command line's arguments, by key.
 */
function conditionRefusal(args: Args) {
  const { status, try: tried, unblock, reason, condition } = args;
  if (typeof status !== 'string' || !WRITTEN_CONDITION_STATUSES.some((s) => s === status))
    return `--status takes ${WRITTEN_CONDITION_STATUSES.join(', ')}, and here it is ${typeof status === 'string' ? status : 'left out'}: ${CONDITION_SHAPE}.`;
  if (typeof tried === 'string' && !/^[1-9][0-9]*$/.test(tried))
    return `--try takes the try of the step, or the asking of the duty, the status speaks of, a whole number from 1, and here it is ${tried}: ${CONDITION_SHAPE}.`;
  if (typeof reason === 'string' && !isConditionReason(reason))
    return `--reason takes a CamelCase code that starts with a capital and holds letters and digits only, and here it is ${reason}: --reason Queued, in ${CONDITION_SHAPE}.`;
  if (typeof unblock === 'string' && !CHECK_UNBLOCKS.some((u) => u === unblock))
    return `--unblock takes ${CHECK_UNBLOCKS.join(', ')}, and here it is ${unblock}: ${CONDITION_SHAPE}.`;
  if (typeof unblock === 'string' && condition === undefined)
    return `--unblock says who unblocks a step's check, and no step is named: name the step before the condition, or leave --unblock out: ${CONDITION_SHAPE}.`;
  if (typeof unblock === 'string' && status !== 'False')
    return `--unblock says who unblocks a False, and here the status is ${status}: write --status False, or leave --unblock out: ${CONDITION_SHAPE}.`;
  return remediesRefusal(args) ?? aboutRefusal(args);
}

/**
 * `nemia condition`: a condition of a step written for its try, or a duty of the run answered for its asking, True, False or Unknown, with
 * the writer's words. Given two names, the second is the duty's: the parser puts it under `step`, the first of the two it fills. The MCP
 * port's tool writes a step's alone, since no agent may answer a duty.
 */
export const CONDITION_WORDS = {
  name: 'condition',
  port: { own: NAMESPACE_FOUND },
  served: [{ endpoint: 'runs.condition' }, { endpoint: 'runs.duty', tool: false }],
  usage:
    '<runId> [<step>] <name> --status True|False|Unknown [--message "<words>"] [--try <n>] [--reason <Code>] [--subject "<words>" [--link <url>]] [--unblock recheck|retry|person] [--remedies \'<json>\']',
  help: [
    'write a condition a check of the step waits on (condition: <name> in its checks:): True lets',
    'the step go on, False refuses it as a failed check is (it counts against retries:, then waits',
    'on you), Unknown leaves it waiting. It speaks of one try of the step: --try, else the try the',
    "step is on now; a status for any other try is refused. The step's own session, and its checks,",
    "are refused: a step never vouches for its own work. A template's program writes it with the",
    'session token it is given.',
    '--message: the words that go with the status; a False one is handed to the next try as the',
    "check's output",
    "--reason: a short CamelCase code of the writer's own (Queued), served beside the message on the check's condition; any status takes one. Its form is checked, and a write without one clears the one before. A program that declares its states for the condition (states: in its program.yaml) gives one of them at every write, a duty's answer included.",
    '--subject: what the condition is about, in one short line (#12), and --link: the http or https',
    'address that opens it, given only with a subject. A write without them clears the ones before.',
    'A duty takes neither.',
    '--unblock: with --status False, who unblocks it: recheck (the check is run again, as after the',
    "machine's memory kill, while retries: has tries left), retry (the step is tried again, told the",
    'message) or person (the step waits on you at once, no retry spent). Left out, the check is',
    "judged as a command's refusal is.",
    '--remedies: with --status False, the ways out of it as a JSON list, the recommended one first: each a',
    'name with the commands to run (acts: a command and its arguments, each a value, a choice or an open',
    'word) or, where no command is the fix, a hint and a link. The message then says only what went wrong.',
    'Left out, Nemia works them out. nemia decide prints them.',
    '<name> may be a thing to do the step asks around its gate (nemia decide lists them): --status True',
    'says you did it, and is kept with who and when; --status Unknown takes that back. Only a person',
    'writes it, at the gate or once the step is approved; a wait is met by the work it names.',
    'nemia condition <runId> <name>, with no step: answer a duty a program of the factory holds in the',
    "run's setup or teardown. True says it is done, and typed by a person skips it; False says it failed",
    'and Unknown that it is under way, and it is owed still. Only the program that declares it now or a',
    'person writes it, once it was asked; --try is the asking it speaks of, else the one it is on.',
  ],
  spec: {
    positionals: [
      { key: 'runId', takes: 'required', kind: 'name', port: RUN_NAMED },
      { key: 'step', takes: 'required', kind: 'name' },
      { key: 'condition', takes: 'optional', kind: 'name' },
    ],
    flags: [
      {
        flag: '--status',
        kind: 'name',
        key: 'status',
        takes: `--status takes ${WRITTEN_CONDITION_STATUSES.join(', ')}: ${CONDITION_SHAPE}.`,
        twice: `nemia condition takes --status once: ${CONDITION_SHAPE}.`,
      },
      {
        flag: '--message',
        kind: 'text',
        key: 'message',
        takes: `--message takes the words that go with the status, quoted: ${CONDITION_SHAPE}.`,
        twice: `nemia condition takes --message once: put all your words in it, quoted — ${CONDITION_SHAPE}.`,
      },
      {
        flag: '--try',
        kind: 'name',
        key: 'try',
        takes: `--try takes the try of the step the status speaks of: ${CONDITION_SHAPE}.`,
        twice: `nemia condition takes --try once: ${CONDITION_SHAPE}.`,
      },
      {
        flag: '--reason',
        kind: 'name',
        key: 'reason',
        takes: `--reason takes a CamelCase code, such as --reason Queued: ${CONDITION_SHAPE}.`,
        twice: `nemia condition takes --reason once: ${CONDITION_SHAPE}.`,
      },
      {
        flag: '--subject',
        kind: 'text',
        key: 'subject',
        takes: `--subject takes what the condition is about, in one short line: ${CONDITION_SHAPE}.`,
        twice: `nemia condition takes --subject once: ${CONDITION_SHAPE}.`,
      },
      {
        flag: '--link',
        kind: 'name',
        key: 'link',
        takes: `--link takes the web address that opens the subject: ${CONDITION_SHAPE}.`,
        twice: `nemia condition takes --link once: ${CONDITION_SHAPE}.`,
      },
      {
        flag: '--unblock',
        kind: 'name',
        key: 'unblock',
        takes: `--unblock takes ${CHECK_UNBLOCKS.join(', ')}: ${CONDITION_SHAPE}.`,
        twice: `nemia condition takes --unblock once: ${CONDITION_SHAPE}.`,
      },
      {
        flag: '--remedies',
        kind: 'text',
        key: 'remedies',
        takes: `--remedies takes the ways out of a False, as a JSON list, quoted: ${CONDITION_SHAPE}.`,
        twice: `nemia condition takes --remedies once, every way out in its list: ${CONDITION_SHAPE}.`,
      },
    ],
    unknown: (arg) =>
      `nemia condition does not take ${arg}. It takes the run, the step where the condition is a step's, the condition's name, --status, --message, --try, --reason, --subject, --link, --unblock and --remedies: ${CONDITION_SHAPE}.`,
    missing: `nemia condition takes the run, the step where the condition is a step's, and the condition's name: ${CONDITION_SHAPE}.`,
  },
  check: conditionRefusal,
  writes: true,
  ticks: true,
  class: 'act',
} as const satisfies CommandWords;
