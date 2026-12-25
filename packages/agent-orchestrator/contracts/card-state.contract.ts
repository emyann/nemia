/**
 * Where a card is in its life (agent-orchestrator, src/inbox/inbox.ts, `cardState`), from the phases of the runs of its work, read now,
 * in the order they were started (`cardWork`): `waiting` while any of them waits on a person, since a run open on the parts it started
 * would hide the part that waits; else the first still in play while one is; once none is, the first that ended without
 * succeeding, so a card whose work a workflow node cut into several runs reads `succeeded` only when every one of them did; and its own
 * word before any run of it stands — `refused`, `queued` or `filed`. A run that sent the card back is no run of its work
 * (contracts/card-work.contract.ts, `sentBackIsHistory`): a card sent back reads its own word again, `filed` or `queued`, however its
 * earlier run ended, until a run is started from it again. Pure, read on every listing, stored nowhere.
 */
import { type Implementation, spec } from '@emyann/tsverify';
import { waitsOnAPerson, type CardState, type RunPhase } from 'objects';

/**
 * A card as its state is read: whether it is queued, whether the tick's last try of its start as it stands was refused, and the phases of
 * the runs of its work (`cardWork`: the run that holds its claim and the runs its nodes started), in the order they were started.
 */
export type CardStateRead = { readonly queued: boolean; readonly refused: boolean; readonly phases: readonly RunPhase[] };

/** Whether a run in `phase` is still in play: not started, at work, or waiting on a person. */
const inPlay = (phase: RunPhase) => phase === 'pending' || phase === 'running' || phase === 'waiting';

/** Whether a run in `phase` ended without succeeding. */
const endedUnsucceeded = (phase: RunPhase) => phase === 'failed' || phase === 'stopped' || phase === 'cancelled';

const cardStateSpec = spec<(card: CardStateRead) => CardState>({
  ensures: {
    waitingWhileAnyWaits: {
      description: 'A card reads waiting exactly while a run of its work waits on a person, whichever run was started first',
      condition: ({ input: [card], output }) => waitsOnAPerson(output) === card.phases.some((p) => waitsOnAPerson(p)),
    },
    elseTheFirstInPlay: {
      description: 'With none waiting on a person, a card a run of whose work is in play reads the first such run’s phase',
      condition: ({ input: [card], output }) => {
        const first = card.phases.find(inPlay);
        return card.phases.some((p) => waitsOnAPerson(p)) || first === undefined || output === first;
      },
    },
    thenTheFirstUnsucceeded: {
      description: 'With none in play, a card a run of whose work ended without succeeding reads the first such run’s phase',
      condition: ({ input: [card], output }) => {
        const first = card.phases.find(endedUnsucceeded);
        return card.phases.some(inPlay) || first === undefined || output === first;
      },
    },
    succeededOnlyWhenEveryOne: {
      description: 'A card reads succeeded only when it has runs and every run of its work succeeded',
      condition: ({ input: [card], output }) =>
        output !== 'succeeded' || (card.phases.length > 0 && card.phases.every((p) => p === 'succeeded')),
    },
    everyOneSucceeded: {
      description: 'A card every run of whose work succeeded, and it has one, reads succeeded',
      condition: ({ input: [card], output }) =>
        !(card.phases.length > 0 && card.phases.every((p) => p === 'succeeded')) || output === 'succeeded',
    },
    refusedBeforeAnyRun: {
      description: 'A card with no run, queued, whose last try of its start was refused, reads refused',
      condition: ({ input: [card], output }) => card.phases.length > 0 || !card.queued || !card.refused || output === 'refused',
    },
    queuedBeforeAnyRun: {
      description: 'A card with no run, queued, whose start was not refused, reads queued',
      condition: ({ input: [card], output }) => card.phases.length > 0 || !card.queued || card.refused || output === 'queued',
    },
    filedBeforeAnyRun: {
      description: 'A card with no run that is not queued reads filed',
      condition: ({ input: [card], output }) => card.phases.length > 0 || card.queued || output === 'filed',
    },
  },
});

/** `cardState`'s type, which src/inbox/inbox.ts takes: where a card is in its life. */
export type CardStateOf = Implementation<typeof cardStateSpec>;
