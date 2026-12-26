/**
 * `nemia inbox resend`: a started card sent on, filed again as a card of its own (`<run>-resent`) to the workflow a person names or naming
 * none for its factory's card triggers, handed the runs it was started as, then the run it came from cancelled when that run waits on a
 * person. A verb: an Effect program over the Card door, the runs' judgement through the engine (`cardRuns`) and `cancelRun`.
 */
import { Cause, Effect, Exit } from 'effect';
import type { Actor } from 'objects';
import { cancelRun } from '../cancel/cancel.verb.ts';
import { CardDoor } from '../cards/cards.store.ts';
import { factoryOrNone } from '../factory/door/factories.store.ts';
import { unattachedRefusal } from '../factory/factory.ts';
import { AlreadyExists, Conflict, Invalid, NotFound } from '../refusal/refusal.ts';
import { noCardFixes, resendCall, resendCardFixes, unknownRunFixes, unofferedFixes } from '../fixes/index.ts';
import { EngineService } from '../runtime-client.ts';
import { WorkflowError } from '../step/step.ts';
import { cardRuns, runPhaseOf, type SummaryHow } from '../summary/summary.verb.ts';
import { RunDoor } from '../runs/runs.store.ts';
import { RunId } from '../record/record.model.ts';
import type { RunPhase } from '../phase/phase.ts';
import { cardWork, workRuns } from './card-work.ts';
import { CARD_IN_PLAY, cardState, cardWorkflowRefusal, inboxNameRefusal, noCardLine, parseInboxCard, type InboxCard } from './inbox.ts';
import { CardName } from './inbox.model.ts';
import { inboxCards } from './inbox.store.ts';
import { resendRefusal, resendRefusalMessage, resentCardName, resentFrom, resentText } from './resend.ts';

/** What `nemia inbox resend` is asked: the card, the workflow it is sent to by name (none for its factory's triggers), and who asks. */
export type ResendAsked = { readonly name: string; readonly workflow?: string; readonly actor?: Actor };

/**
 * What `nemia inbox resend` did: the card filed and its file, the card and run it was sent on from, and the run cancelled (`cancelled`, by
 * id), or why that run was not (`cancelLeft`, the cancel's own words) when it waited on a person and its cancel failed. Neither for a run
 * that had ended.
 */
export type Resent = {
  card: InboxCard;
  file: string;
  from: { card: string; run: string };
  cancelled?: string;
  cancelLeft?: string;
};

/**
 * The refusal `resendRefusal`'s word is answered as: an unstarted card is no conflict, only a card to queue or start; a card sent on
 * already is the name taken.
 * @param why What `resendRefusal` says.
 * @param message The words of the refusal.
 * @param asked The card or the run asked to be sent on.
 * @param sent The name the card would be filed again under.
 */
const refusalOf = (why: 'unstarted' | 'sent' | 'in-flight', message: string, asked: { kind: 'Card' | 'Run'; name: string }, sent: string) =>
  why === 'unstarted'
    ? new Invalid({ details: asked, message })
    : why === 'sent'
      ? new AlreadyExists({ details: { kind: 'Card', name: sent }, message })
      : new Conflict({ details: asked, message });

/**
 * Send the card `asked.name` on: its runs judged now through the engine (`cardRuns`, over `how`), refused as `resendRefusal` says
 * (`unstarted` as `Invalid`, `sent` and `in-flight` as `Conflict`), then filed through the Card door as `<run>-resent` (`resentText`),
 * and only then, when the run it is sent on from waits on a person, that run cancelled by `asked.actor` (`cancelRun`). A cancel that fails
 * never undoes the card: it is said on `cancelLeft`, and asking again is refused as `sent`, so the person cancels it with `nemia cancel`.
 *
 * Refused by name, exit 2, before anything is written: a name that is no card's (`inboxNameRefusal`), a workflow that is no workflow's
 * name (`cardWorkflowRefusal`), a card not there (`NotFound`, naming the cards), a card that does not read, and a workflow its factory does
 * not offer (`unattachedRefusal`). A card already at the new card's name, filed between the read and the write, is the door's `Conflict`.
 * @param asked The card by name, the workflow it is sent to (none for its factory's card triggers), and who asks.
 * @param how The store's root, the informer and whether its answers are verified, which the card's runs are judged through.
 */
export const resendCard = Effect.fn('resendCard')(function* (asked: ResendAsked, how: SummaryHow) {
  const { name, workflow, actor } = asked;
  const wrongName = inboxNameRefusal(name);
  if (wrongName)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Card', name, causes: [{ reason: 'FieldValueInvalid', field: 'metadata.name' }] },
        message: wrongName,
      }),
    );
  const wrongWorkflow = workflow === undefined ? undefined : cardWorkflowRefusal('--workflow', workflow, 'Nothing was filed.');
  if (wrongWorkflow !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Card', name, causes: [{ reason: 'FieldValueInvalid', field: 'spec.workflow' }] },
        message: wrongWorkflow,
      }),
    );
  const door = yield* CardDoor;
  const text = yield* door.cards.read(CardName.read(name));
  if (text === null) {
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Card', name, remedies: noCardFixes('inbox resend') },
        message: `${noCardLine(name, yield* inboxCards())} Nothing was filed.`,
      }),
    );
  }
  const card = yield* Effect.try({ try: () => parseInboxCard(`${name}.md`, text), catch: (err) => err as WorkflowError });
  const all = yield* cardRuns(yield* EngineService, how);
  const claims = yield* (yield* RunDoor).runs.claims();
  const runs = cardWork(card.name, workRuns(all, claims)).flatMap((id) => all.find((r) => r.id === id) ?? []);
  return yield* sentOn({ of: 'Card', name, card, runs, workflow, actor });
});

/** What `sentOn` sends on: the name asked (a card's or a run's), its card as read, its runs as read now in the order they were started. */
type SendOn = {
  readonly of: 'Card' | 'Run';
  readonly name: string;
  readonly card: InboxCard;
  readonly runs: readonly { readonly id: string; readonly phase: RunPhase }[];
  readonly workflow: string | undefined;
  readonly actor: Actor | undefined;
};

/**
 * File `card` again as `<run>-resent` from its run (`resentFrom`), refused as `resendRefusal` says, then cancel that run
 * where it waits on a person.
 */
const sentOn = Effect.fnUntraced(function* ({ of, name, card, runs, workflow, actor }: SendOn) {
  const door = yield* CardDoor;
  const run = resentFrom(runs);
  const state = cardState({ queued: false, refused: false, phases: run === undefined ? [] : [run.phase] });
  const taken = run !== undefined && (yield* door.cards.read(CardName.read(resentCardName(run.id)))) !== null;
  const why = resendRefusal({ state, taken });
  if (why !== null || run === undefined) {
    const said = why ?? 'unstarted';
    return yield* Effect.fail(
      refusalOf(said, resendRefusalMessage(said, name, run?.id, CARD_IN_PLAY[state]), { kind: of, name }, resentCardName(run?.id ?? name)),
    );
  }
  const factory = yield* factoryOrNone(card.factory);
  const unattached = workflow === undefined || factory === undefined ? undefined : unattachedRefusal(factory, workflow);
  if (factory !== undefined && unattached !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: {
          kind: of,
          name,
          causes: [{ reason: 'FieldValueNotSupported', field: 'spec.workflow' }],
          remedies: unofferedFixes(factory, resendCall(of, name)),
        },
        message: `${unattached} Nothing was filed.`,
      }),
    );
  const sent = resentCardName(run.id);
  const written = resentText(
    card,
    run.id,
    runs.map((r) => r.id),
    workflow,
    new Date().toISOString(),
  );
  const file = yield* door.cards.add(CardName.read(sent), written);
  const out: Resent = { card: parseInboxCard(`${sent}.md`, written), file, from: { card: card.name, run: run.id } };
  if (state !== 'waiting') return out;
  const cancelled = yield* Effect.exit(cancelRun(run.id, actor));
  if (Exit.isSuccess(cancelled)) return { ...out, cancelled: run.id } satisfies Resent;
  const err = Cause.squash(cancelled.cause);
  const left = `${err instanceof Error ? err.message : String(err)} — the card was filed all the same: call the run off with nemia cancel ${run.id}.`;
  return { ...out, cancelLeft: left } satisfies Resent;
});

/** What `nemia resend` is asked: the run by id, the workflow it is sent to by name (none for its factory's card triggers), and who asks. */
export type ResendRunAsked = { readonly run: string; readonly workflow?: string; readonly actor?: Actor };

/**
 * `nemia resend <run>`: a run with no card behind it sent on, filed as a card of its own (`<run>-resent`) from the run's brief and labels,
 * in its factory, handed the run as context, to the workflow a person names or naming none for its factory's card triggers; then the run
 * cancelled when it waits on a person. As `resendCard` does for a card, the same refusals and the same cancel.
 *
 * Refused by name, exit 2, before anything is written: a run not in the store (`NotFound`), a run started from a card (`Invalid`, its way
 * out the card sent on), a workflow that is no workflow's name or its factory does not offer, and a run still at work or sent on
 * already (`Conflict`).
 * @param asked The run by id, the workflow it is sent to, and who asks.
 * @param how The store's root, the informer and whether its answers are verified, which the run's phase is judged through.
 */
export const resendRun = Effect.fn('resendRun')(function* (asked: ResendRunAsked, how: SummaryHow) {
  const { run: id, workflow, actor } = asked;
  const wrongWorkflow = workflow === undefined ? undefined : cardWorkflowRefusal('--workflow', workflow, 'Nothing was filed.');
  if (wrongWorkflow !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: { kind: 'Run', name: id, causes: [{ reason: 'FieldValueInvalid', field: 'spec.workflow' }] },
        message: wrongWorkflow,
      }),
    );
  const run = yield* (yield* RunDoor).runs.find(RunId.read(id), () => {});
  if (run === undefined)
    return yield* Effect.fail(
      new NotFound({
        details: { kind: 'Run', name: id, remedies: unknownRunFixes('resend') },
        message: `There is no run ${id}. Nothing was filed.`,
      }),
    );
  if (run.from !== undefined)
    return yield* Effect.fail(
      new Invalid({
        details: {
          kind: 'Run',
          name: id,
          causes: [{ reason: 'FieldValueInvalid', field: 'spec.from' }],
          remedies: resendCardFixes(run.from.inbox, workflow, run.factory),
        },
        message: `${id} was started from the card ${run.from.inbox}, and the card is what is sent on. Nothing was filed.`,
      }),
    );
  const phase = yield* runPhaseOf(yield* EngineService, how, id);
  const labels = run.labels;
  const card: InboxCard = {
    name: id,
    file: `${id}.md`,
    body: run.brief.trim(),
    ...(run.factory !== undefined ? { factory: run.factory } : {}),
    ...(labels !== undefined && Object.keys(labels).length ? { labels } : {}),
  };
  return yield* sentOn({ of: 'Run', name: id, card, runs: phase === undefined ? [] : [{ id, phase }], workflow, actor });
});
