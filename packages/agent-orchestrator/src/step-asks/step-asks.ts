/**
 * What a step asks a person for around its gate, as data: one shape any agent's `output:` schema may declare a field of
 * (`"x-shape": "asks"`, expanded by `expandShapes` in question.ts as `parts` is), decoded strictly (`asksOf`) and refused back to its
 * agent where it cannot hold (`asksRefusals`). A `wait` names a run or a card, and is met when that work succeeds; a `do` is something
 * only a person can do outside Nemia, met when they say so (`nemia condition`). Approving the step's gate holds what comes after it until
 * every open wait is met (`approvalHolds`). An ask never refuses an approval.
 *
 * Pure. Each decision is typed by `contracts/step-asks.contract.ts`, which proves it. What the store says of a wait is read by
 * `asks-read.verb.ts`.
 */
import type {
  ApprovalHoldLifts,
  ApprovalHolds,
  AskStateOf,
  AskTarget,
  AsksRefusal,
  AsksRefused,
  AskWriteRefused,
  HeldFirst,
  SentUnderHold,
  WaitAskRefused,
} from '../../contracts/step-asks.contract.ts';
import type { StepAsk, StepAskKind } from 'objects';
import type { Closeout } from '../closeout/index.ts';
import { fieldsMatchingOnce, fieldsOf, itemsOf, knownSchemas } from '../shape/index.ts';
import { stepChecks, type StepSpec } from '../step/step.ts';

/** A wait a step signed off with: a name of its own, the run or card it is on, and why. */
export type WaitAsk = { kind: 'wait'; name: string; on: AskTarget; why: string };

/** Something only a person can do outside Nemia: a name of its own, the words, and why. */
export type DoAsk = { kind: 'do'; name: string; what: string; why: string };

/** One ask of a step, as its closeout gave it. */
export type StepAskSaid = WaitAsk | DoAsk;

const ASK_NAME = {
  type: 'string',
  description: 'A lowercase word (letters, digits, dashes) this ask is found by. Once each, and no name a check of the step waits on.',
};

/** The shape a field of asks is, as its schema; strict, as every schema handed to a harness is. */
export const ASKS_SCHEMA = {
  type: 'array',
  items: {
    anyOf: [
      {
        type: 'object',
        description: 'Work what comes after the gate waits for: it is held until that work succeeds.',
        properties: {
          kind: { type: 'string', enum: ['wait'] },
          name: ASK_NAME,
          on: {
            type: 'object',
            properties: {
              kind: { type: 'string', enum: ['Run', 'Card'], description: 'Whether `name` is a run or a card.' },
              name: { type: 'string', description: "The run's id, or the card's name, as Nemia lists it." },
            },
            required: ['kind', 'name'],
            additionalProperties: false,
          },
          why: { type: 'string', description: 'Why it waits, in one line a person reads.' },
        },
        required: ['kind', 'name', 'on', 'why'],
        additionalProperties: false,
      },
      {
        type: 'object',
        description: 'Something only a person can do, outside Nemia. A person says when it is done.',
        properties: {
          kind: { type: 'string', enum: ['do'] },
          name: ASK_NAME,
          what: { type: 'string', description: 'What the person does, in one line.' },
          why: { type: 'string', description: 'Why it is needed, in one line a person reads.' },
        },
        required: ['kind', 'name', 'what', 'why'],
        additionalProperties: false,
      },
    ],
  },
};

/** `ASKS_SCHEMA`, written out once (`knownSchemas`). */
const ASKS_SCHEMAS = knownSchemas([ASKS_SCHEMA]);

/** An ask's name: a lowercase word. */
const NAME = /^[a-z0-9][a-z0-9-]*$/;

/**
 * What a step at its gate asks besides a yes, with the counts its waiting line says: the open waits, the open things to do, and the
 * changes its approval carries out; and those counts in words (`askingWords`), empty where none is left, which a pure reader takes as said
 * since `objects` loads all of effect.
 */
export type GateAsking = { asks: StepAsk[]; waits: number; toDo: number; toFile: number; words: string };

/**
 * An ask in one line, as a gate's note, the feed and `nemia decide` say it: its kind, what it asks and why, its state, and the command that
 * meets it. It says nothing that moves while the work it waits on does, so a feed that keeps it writes no line for a cost or a step.
 * @param ask The ask as served.
 */
export const askLine = (ask: Pick<StepAsk, 'kind' | 'words' | 'why' | 'state' | 'command'>) =>
  `${ask.kind}: ${ask.words} — ${ask.why} (${ask.state}${ask.command === null ? '' : `: ${ask.command}`})`;

/**
 * What a wait asks, in one line.
 * @param on The run or the card it waits on.
 */
export const waitWords = (on: AskTarget) => (on.kind === 'Run' ? `${on.name} succeeds` : `the work of card ${on.name} succeeds`);

/** The keys an ask of each kind has, sorted. */
const ASK_KEYS = { wait: ['kind', 'name', 'on', 'why'], do: ['kind', 'name', 'what', 'why'] };

/**
 * The fields a step's `output:` declares whose schema is `ASKS_SCHEMA`, in the schema's order: none for a step without `output:`.
 * @param step The step whose `output:` is read, or undefined where there is none, which declares no field.
 */
export const askFields = fieldsMatchingOnce(ASKS_SCHEMAS);

/** Whether `value` is one line of text. */
const isLine = (value: unknown): value is string => typeof value === 'string' && value.trim() !== '' && !value.includes('\n');

/** Why an object does not have exactly `keys`, or null. */
function keysProblem(given: Readonly<Record<string, unknown>>, keys: readonly string[], at: string, what: string) {
  // oxlint-disable-next-line unicorn/no-useless-spread -- the verifier sees only a spread as allocated here (`fieldsOf`)
  const has = [...Object.keys(given)];
  has.sort();
  return has.join() === keys.join() ? null : `${at} has the keys ${has.join(', ') || 'none'}, and ${what} has ${keys.join(', ')}`;
}

/** What a wait is on, read, or why it names nothing. */
function targetOf(value: unknown, at: string) {
  const on = fieldsOf(value);
  if (!on) return `${at}'s \`on\` is not an object of \`kind\` and \`name\``;
  const keys = keysProblem(on, ['kind', 'name'], `${at}'s \`on\``, 'what a wait is on');
  if (keys !== null) return keys;
  const { kind, name } = on;
  if (kind !== 'Run' && kind !== 'Card') return `${at}'s \`on.kind\` is neither \`Run\` nor \`Card\``;
  if (!isLine(name)) return `${at}'s \`on.name\` is not one line of text`;
  return { kind, name } satisfies AskTarget as AskTarget;
}

/** One ask read, or why it is not one. */
function oneAsk(value: unknown, at: string) {
  const a = fieldsOf(value);
  if (!a) return `${at} is not an object`;
  const { name, why } = a;
  const kind: StepAskKind | undefined = a.kind === 'wait' || a.kind === 'do' ? a.kind : undefined;
  if (kind === undefined) return `${at}'s \`kind\` is neither \`wait\` nor \`do\``;
  const keys = keysProblem(a, ASK_KEYS[kind], at, `a \`${kind}\``);
  if (keys !== null) return keys;
  if (typeof name !== 'string' || !NAME.test(name)) return `${at}'s \`name\` is not a lowercase word (letters, digits, dashes)`;
  if (!isLine(why)) return `${at}'s \`why\` is not one line of text`;
  if (kind === 'do') {
    const what = a.what;
    return isLine(what) ? ({ kind, name, what, why } satisfies DoAsk) : `${at}'s \`what\` is not one line of text`;
  }
  const on = targetOf(a.on, at);
  return typeof on === 'string' ? on : ({ kind, name, on, why } satisfies WaitAsk);
}

/**
 * A field's value read as asks, strictly, or why it is not: a list of asks, each with exactly the keys of its kind. Whether the names are
 * unique is `asksRefused`'s. Read afresh from `value`.
 * @param value The field's value as the closeout gave it, of any shape.
 */
function asksOf(value: unknown) {
  const items = itemsOf(value);
  if (!items) return { error: 'the asks are not a list' };
  const asks: StepAskSaid[] = [];
  for (const [i, item] of items.entries()) {
    const a = oneAsk(item, `ask ${i + 1}`);
    if (typeof a === 'string') return { error: a };
    asks.push(a);
  }
  return asks;
}

/**
 * Every ask a step signed off with, each with the field that asks it, over each of its fields of the shape, in order: none where it said
 * none, and none of a field that does not decode, which the run refuses.
 * @param step The step as its workflow says it; undefined where it is not known.
 * @param said The step's closeout, an error where it did not read, or undefined where none is there.
 */
export function stepAsksOf(step: StepSpec | undefined, said: Closeout | { error: string } | undefined) {
  if (!step || !said || 'error' in said) return [];
  return askFields(step).flatMap((field) => {
    const asks = asksOf(said.output?.[field]);
    return Array.isArray(asks) ? asks.map((ask) => ({ ...ask, field })) : [];
  });
}

/**
 * Why a list of asks is refused at sign-off, or null: two of one name, two waits on one thing, or a name a check of the step waits on.
 * @param asks Each ask's name and what it waits on, null for a thing to do.
 * @param conditions The names the step's checks wait on (`condition:`).
 * @public
 */
export const asksRefused: AsksRefused = (asks, conditions) => {
  const twice = asks.find((a, i) => asks.some((b, j) => i !== j && a.name === b.name));
  if (twice !== undefined) return { reason: 'Twice', name: twice.name };
  const again = asks.find((a, i) =>
    asks.some((b, j) => i !== j && a.on !== null && b.on !== null && a.on.kind === b.on.kind && a.on.name === b.on.name),
  );
  if (again !== undefined) return { reason: 'WaitedTwice', name: again.name };
  const taken = asks.find((a) => conditions.includes(a.name));
  return taken === undefined ? null : { reason: 'Taken', name: taken.name };
};

/** What each refusal of a list says and what to write instead. */
const LIST_WORDS: Record<AsksRefusal['reason'], (name: string) => string> = {
  Twice: (name) => `two asks are named ${JSON.stringify(name)}: give each a name of its own`,
  WaitedTwice: (name) => `${JSON.stringify(name)} waits on what another ask already waits on: keep one of them`,
  Taken: (name) => `${JSON.stringify(name)} is a condition a check of this step waits on: name the ask something else`,
};

/**
 * Why the run does not take a closeout's asks, each a sentence that names the field, says why and what to do: a field that does not
 * decode, and a list `asksRefused` refuses, over every field of the shape together. What only the store can say of a wait is
 * `readAsks`'s (asks-read.verb.ts). None for a closeout not there or unreadable, nor of a field it did not give.
 * @param step The step that closed out, or undefined where it is not in the workflow, which refuses nothing.
 * @param said The step's closeout, an error where it did not read, or undefined where none is there.
 */
export function asksRefusals(step: StepSpec | undefined, said: Closeout | { error: string } | undefined) {
  if (!step || !said || 'error' in said) return [];
  const fields = askFields(step).filter((field) => said.output?.[field] !== undefined);
  if (!fields.length) return [];
  const undecoded = fields.flatMap((field) => {
    const asks = asksOf(said.output?.[field]);
    return Array.isArray(asks) ? [] : [`\`${field}\` is not read as asks: ${asks.error}. Mend the field and sign off again.`];
  });
  const conditions = stepChecks(step).flatMap((c) => (c.condition === undefined ? [] : [c.condition]));
  const refused = asksRefused(
    stepAsksOf(step, said).map((a) => ({ name: a.name, on: a.kind === 'wait' ? a.on : null })),
    conditions,
  );
  return refused === null
    ? undecoded
    : [
        ...undecoded,
        `${fields.map((f) => `\`${f}\``).join(' and ')} cannot hold: ${LIST_WORDS[refused.reason](refused.name)}, and sign off again.`,
      ];
}

/**
 * Why a wait is refused at sign-off, or null: what it names is not there, is the run itself, was cancelled, or already waits on the run.
 * @param facts What the store says of the run or card it names.
 */
export const waitAskRefused: WaitAskRefused = (facts) => {
  if (!facts.known) return 'Unknown';
  if (facts.own) return 'Itself';
  if (facts.cancelled) return 'Cancelled';
  return facts.waitsBack ? 'Circle' : null;
};

/**
 * Why a word written on an ask is refused, or null: only a person writes one, on a thing to do, of the try the step is on.
 * @param write The ask's kind, whether a person writes, the try spoken of and the try the step is on.
 */
export const askWriteRefused: AskWriteRefused = (write) => {
  if (!write.person) return 'NotPerson';
  if (write.kind === 'wait') return 'Waits';
  return write.try === write.currentTry ? null : 'OtherTry';
};

/**
 * Whether an ask is open or met.
 * @param ask The ask as its state is judged: where its run or its card's work stands, or the word written on a thing to do.
 */
export const askStateOf: AskStateOf = (ask) => {
  if (ask.kind === 'do') return ask.status === 'True' ? 'met' : 'open';
  if (ask.on === 'Run') return ask.standing.kind === 'released' ? 'met' : 'open';
  return ask.release.kind === 'released' ? 'met' : 'open';
};

/**
 * What an approval holds its run until, or null for no hold: every open wait of the gated step, where something comes after the gate.
 * @param waits Each wait of the step, and whether it is met.
 * @param follows Whether anything comes after the gate but what carries out the changes it accepts.
 */
export const approvalHolds: ApprovalHolds = (waits, follows) => {
  if (!follows || !waits.some((w) => !w.met)) return null;
  const open = waits.filter((w) => !w.met);
  return {
    runs: open.filter((w) => w.on.kind === 'Run').map((w) => w.on.name),
    cards: open.filter((w) => w.on.kind === 'Card').map((w) => w.on.name),
  };
};

/**
 * The nodes an open wait holds first once its gate is approved, by name: the first work behind the gate, or, where none is known to come,
 * the first condition; none where only what carries out the accepted changes comes after.
 * @param behind Each node after the gate, and what comes before it there.
 */
export const heldFirst: HeldFirst = (behind) => {
  const work = behind.filter((b) => b.role === 'works' && !b.passed && !b.afterWork);
  const first = work.length > 0 ? work : behind.filter((b) => b.role === 'routes' && !b.afterRoute);
  return first.map((b) => b.name);
};

/**
 * Whether a node due is sent though its run is held: only one that carries out the changes accepted at the gate whose approval put the
 * hold.
 * @param node Whether the node carries out accepted changes, and the gated steps it comes after.
 * @param gate The step whose approval put the hold, null for a hold a person put.
 */
export const sentUnderHold: SentUnderHold = (node, gate) => gate !== null && node.applies && node.behind.includes(gate);

/**
 * Whether taking an approval back lifts the hold on its run: only the hold that approval put.
 * @param approval The approval taken back.
 * @param heldBy The approval that put the hold, null for a hold a person put.
 */
export const approvalHoldLifts: ApprovalHoldLifts = (approval, heldBy) =>
  heldBy !== null && heldBy.step === approval.step && heldBy.try === approval.try;
