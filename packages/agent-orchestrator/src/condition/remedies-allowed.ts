/**
 * Whether the remedies a write gives beside a condition may be kept: with a False alone, and each act one its command takes (`actJudged`,
 * objects, over the commands an act may name). Asked by the handler, for the command line and the api alike, once the caller and the try
 * are judged, so nothing is kept that a person would press and be refused.
 */
import { Effect } from 'effect';
import { type Act, ACT_WORDS, type ActRefused, actJudged, actLine, type CauseCode, type Remedy } from 'objects';
import { Invalid } from '../refusal/refusal.ts';

/** The cause code of each refusal of an act. */
const CAUSES = {
  CommandUnknown: 'FieldValueNotSupported',
  ArgumentUnknown: 'FieldValueNotSupported',
  ArgumentRequired: 'FieldValueRequired',
  ArgumentInvalid: 'FieldValueInvalid',
  ArgumentsDisagree: 'FieldValueInvalid',
  CheckRefused: 'FieldValueInvalid',
} as const satisfies Record<ActRefused['reason'], CauseCode>;

/** What is wrong with an act and what mends it, by why it is refused. */
const SAID: Readonly<Record<ActRefused['reason'], (act: Act, argument: string | null) => string>> = {
  CommandUnknown: ({ command }) =>
    `${command} is no command a remedy may run. Name one of runs, cards, factories or definitions, or say it in words: {"name": …, "hint": "…"}.`,
  ArgumentUnknown: ({ command }, argument) => `nemia ${command} takes no argument ${argument}. Leave it out (nemia ${command} --help).`,
  ArgumentRequired: ({ command }, argument) =>
    `nemia ${command} needs ${argument}. Give it a value, a choice, or an open word the person fills: {"open": "${argument}"}.`,
  ArgumentInvalid: ({ command }, argument) =>
    `What ${argument} is given is not of the kind nemia ${command} takes there. Give each value as its help says (nemia ${command} --help).`,
  ArgumentsDisagree: (act) =>
    `Its arguments say different things, and its line would be read otherwise: ${actLine(ACT_WORDS, act)}. Keep one of them.`,
  CheckRefused: (act) =>
    `nemia ${act.command} refuses these arguments as they are: ${actLine(ACT_WORDS, act)}. Type it to read why, and mend them.`,
};

/** Where in the write an act is wrong: its command, its arguments, or one of them. */
const fieldOf = ({ reason, argument }: ActRefused) =>
  reason === 'CommandUnknown' ? 'command' : argument === null ? 'args' : `args.${argument}`;

/** The first act of `remedies` that may not be kept, with why and its place in the write, undefined where each may. */
const firstRefused = (remedies: readonly Remedy[]) =>
  remedies
    .flatMap((remedy, at) =>
      ('acts' in remedy ? remedy.acts : []).map((act, nth) => ({
        act,
        refused: actJudged(ACT_WORDS, act),
        place: `payload.remedies[${at}].acts[${nth}]`,
        name: remedy.name,
      })),
    )
    .flatMap((one) => (one.refused === null ? [] : [{ ...one, refused: one.refused }]))[0];

/**
 * Refuses remedies beside a status that is not False, and an act its command does not take, naming the remedy and its place in the write.
 * @param written The run, the line that writes the condition, its status, and the remedies the write gives, undefined for none.
 */
export const remediesAllowed = ({
  runId,
  line,
  status,
  remedies,
}: {
  readonly runId: string;
  readonly line: string;
  readonly status: string;
  readonly remedies: Remedy[] | undefined;
}) => {
  const invalid = (reason: CauseCode, field: string, message: string) =>
    Effect.fail(new Invalid({ details: { kind: 'Run', name: runId, causes: [{ reason, field }] }, message }));
  if (remedies === undefined) return Effect.void;
  if (status !== 'False')
    return invalid(
      'FieldValueInvalid',
      'payload.remedies',
      `Remedies are the ways out of a False, and here the status is ${status}. Write --status False, or leave them out: ${line}.`,
    );
  const found = firstRefused(remedies);
  if (found === undefined) return Effect.void;
  const { act, refused, place, name } = found;
  return invalid(
    CAUSES[refused.reason],
    `${place}.${fieldOf(refused)}`,
    `The remedy "${name}": ${SAID[refused.reason](act, refused.argument)}`,
  );
};
