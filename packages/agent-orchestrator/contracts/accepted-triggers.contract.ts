/**
 * The suggested starts a factory accepted, as its tree's wiring holds them (agent-orchestrator, src/factory/applied/accepted.ts,
 * `acceptedOf`): what an upgrade that accepts a workflow's suggestion (`--accept <name>`) writes with the workflow, in the same render,
 * so the Trigger lands when the workflow does and never names a workflow the factory has not yet.
 *
 * A suggestion is named as the upgrade's plan names it (`suggests[].name`): a time by its workflow, the cards by `<workflow>-cards`. The
 * factory's file keeps the names it accepted (`template.accepts`); each render reads the suggestions of every workflow the tree holds and
 * writes the accepted ones into the wiring, a card start as a trigger and a time as a schedule, as a template's own triggers are written.
 * A name accepted whose workflow has gone (its add-on detached) is dropped from what the file keeps; a name asked now that no workflow
 * suggests is refused, by the caller, naming those suggested. Declining one takes it out, and wins over accepting it in the same filing.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** One start a workflow of the tree suggests, under the name the plan gives it, with what the wiring writes for it. */
export type Offered =
  | { readonly name: string; readonly workflow: string; readonly kind: 'cards'; readonly labelSelector: string }
  | {
      readonly name: string;
      readonly workflow: string;
      readonly kind: 'time';
      readonly cron: string;
      readonly brief: string;
      readonly tz?: string;
    };

/** What is asked: the names the factory's file accepted before, those this filing accepts, and those it declines. */
export type AcceptAsked = {
  readonly held: readonly string[];
  readonly accept: readonly string[];
  readonly decline: readonly string[];
};

/**
 * What the render writes and the file keeps: the card triggers and the schedules the wiring gains, each by its name; the names the file
 * keeps accepted, in order; and the names asked now that no workflow suggests.
 */
export type Accepted = {
  readonly triggers: readonly { readonly name: string; readonly workflow: string; readonly labelSelector: string }[];
  readonly schedules: readonly {
    readonly workflow: string;
    readonly cron: string;
    readonly brief: string;
    readonly tz?: string;
  }[];
  readonly accepts: readonly string[];
  readonly unknownAccept: readonly string[];
  readonly unknownDecline: readonly string[];
};

/** Whether `name` is accepted once the filing is done: held or asked, and not declined. */
const wanted = (asked: AcceptAsked, name: string) =>
  (asked.held.includes(name) || asked.accept.includes(name)) && !asked.decline.includes(name);

/** Whether a start named `name` is offered. */
const offeredNamed = (offered: readonly Offered[], name: string) => offered.some((o) => o.name === name);

const acceptedSpec = spec<(offered: readonly Offered[], asked: AcceptAsked) => Accepted>({
  requires: ({ input: [offered] }) => offered.every((o, i) => !offered.slice(0, i).some((p) => p.name === o.name)),
  ensures: {
    acceptedCardIsATrigger: {
      description: 'A card start accepted is a trigger of the wiring, by its name, onto its workflow, with its selector',
      condition: ({ input: [offered, asked], output }) =>
        offered.every(
          (o) =>
            o.kind !== 'cards' ||
            !wanted(asked, o.name) ||
            output.triggers.some((t) => t.name === o.name && t.workflow === o.workflow && t.labelSelector === o.labelSelector),
        ),
    },
    acceptedTimeIsASchedule: {
      description: 'A time accepted is a schedule of the wiring, by its workflow, with its cron, brief and zone',
      condition: ({ input: [offered, asked], output }) =>
        offered.every(
          (o) =>
            o.kind !== 'time' ||
            !wanted(asked, o.name) ||
            output.schedules.some((s) => s.workflow === o.workflow && s.cron === o.cron && s.brief === o.brief && s.tz === o.tz),
        ),
    },
    nothingNotAccepted: {
      description: 'The wiring gains no start the factory did not accept, nor one it declined: a suggestion alone starts nothing',
      condition: ({ input: [offered, asked], output }) =>
        output.triggers.every((t) => offered.some((o) => o.kind === 'cards' && o.name === t.name) && wanted(asked, t.name)) &&
        output.schedules.every((s) => offered.some((o) => o.kind === 'time' && o.workflow === s.workflow && wanted(asked, o.name))),
    },
    keptExactlyTheAcceptedOffered: {
      description: 'The file keeps a name exactly where it is accepted and a workflow of the tree still suggests it, once each',
      condition: ({ input: [offered, asked], output }) =>
        offered.every((o) => !wanted(asked, o.name) || output.accepts.includes(o.name)) &&
        output.accepts.every((n, i) => wanted(asked, n) && offeredNamed(offered, n) && !output.accepts.slice(0, i).includes(n)),
    },
    everyUnofferedAcceptIsUnknown: {
      description: 'A name accepted now that no workflow suggests is said unknown',
      condition: ({ input: [offered, asked], output }) =>
        asked.accept.every((n) => offeredNamed(offered, n) || output.unknownAccept.includes(n)),
    },
    everyUnofferedDeclineIsUnknown: {
      description: 'A name declined now that no workflow suggests is said unknown',
      condition: ({ input: [offered, asked], output }) =>
        asked.decline.every((n) => offeredNamed(offered, n) || output.unknownDecline.includes(n)),
    },
    unknownIsAskedAndUnoffered: {
      description: 'A name said unknown was accepted or declined now, and no workflow suggests it',
      condition: ({ input: [offered, asked], output }) =>
        output.unknownAccept.every((n) => asked.accept.includes(n) && !offeredNamed(offered, n)) &&
        output.unknownDecline.every((n) => asked.decline.includes(n) && !offeredNamed(offered, n)),
    },
  },
});

/** `acceptedOf`'s type, which the code takes: it then imports nothing of tsverify. */
export type AcceptedOf = Implementation<typeof acceptedSpec>;
