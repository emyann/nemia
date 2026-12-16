/**
 * The Proposal door's contract (`ProposalDoor`, `src/proposal/proposal.store.ts`), as walks (`door-walks.ts`, awaited by `walkedOn`):
 * every method's rows, run on the rooted keyspace and on the memory stand-in by `src/proposal/proposal.store.test.ts`. A proposal made
 * is read back at the revision of its record, listed by name in its factory alone, and its factory listed; one written back is at a
 * greater revision, and a list's revision is at least each of its items'. And the door's refusals: a name taken (`AlreadyExists`), one
 * moved that is not there (`NotFound`), one moved from a revision it is no longer at (`Conflict`), one moved by an event its phase refuses
 * (`Conflict`), one moved with no revision (`Invalid`), a name that is no
 * proposal's or no factory's and a proposal that names no namespace (`Invalid`), one the model's `Proposal` refuses (`Invalid`), and one
 * larger than a record holds (`Invalid`), nothing written.
 */
import { objectLines, type Proposal, type ProposalPhase } from 'objects';
import { thisProcess } from '../src/daemon/daemon.store.ts';
import { proposalMove, type ProposalEvent } from '../src/proposal/machine.ts';
import type { AsyncDoorWalk } from './door-walks.ts';
import { acted, settled } from './door-walks.ts';
import fs from 'node:fs';
import path from 'node:path';
import { Effect } from 'effect';
import { StoreRoot } from '../src/config/root.store.ts';
import { ProposalDoor, type ProposalDoorShape } from '../src/proposal/proposal.store.ts';

type Walk = AsyncDoorWalk<ProposalDoorShape>;

/** A waiting proposal `name` of `factory`, of one Workflow update. */
export const aProposal = (name: string, factory = 'acme') =>
  ({
    apiVersion: 'nemia/v1',
    kind: 'Proposal',
    metadata: { name, namespace: factory, creationTimestamp: '2026-11-01T00:00:00.000Z', resourceVersion: '' },
    spec: {
      objects: [{ kind: 'Workflow', metadata: { name: 'dev', resourceVersion: 'abc' }, spec: { nodes: [] } }],
      title: 'Change the dev workflow',
    },
    status: {
      phase: 'waiting',
      proposedBy: { agent: 'implementer' },
      changes: [{ resource: 'workflows', name: 'dev', verb: 'update', access: 'same' }],
      widens: false,
    },
  }) satisfies Proposal;

/** The spec a Workflow had before a proposal of the walks applied. */
const WAS = { steps: [{ name: 'plan', keys: {}, body: 'one\ntwo' }] };

/** The events a proposal is asked, in the order of the walk. */
const EVENTS: readonly ProposalEvent[] = ['approve', 'decline', 'claim', 'apply', 'fail', 'interrupt', 'stale', 'lapse', 'drop'];

/** The events that bring a proposal from waiting to each phase. */
const PATHS: Readonly<Record<ProposalPhase, readonly ProposalEvent[]>> = {
  waiting: [],
  approved: ['approve'],
  applying: ['approve', 'claim'],
  applied: ['approve', 'claim', 'apply'],
  declined: ['decline'],
  stale: ['approve', 'stale'],
  dropped: ['approve', 'drop'],
  failed: ['approve', 'claim', 'fail'],
};

/** Who declined, as a decline's status names them. */
export const DECLINED_BY = { user: 'owner', at: '2026-11-02T00:00:00.000Z' } as const;

/** `proposal`'s status as it is to stand but for the phase and the claim, which the door writes, naming who declined for a decline. */
const kept = (proposal: Proposal) => {
  const { phase: _phase, applyingBy: _claim, ...status } = proposal.status;
  return { ...status, declinedBy: DECLINED_BY };
};

/** What the walk of `phase` says, by the machine: each event refused, or the phase it moves to; it stops at the first it moves. */
const expectedOutcomes = (phase: string) => {
  const out: string[] = [];
  for (const event of EVENTS) {
    const move = proposalMove(phase as ProposalPhase, event);
    if (move.kind === 'edge') {
      out.push(`${event}: ${move.to}, greater true`);
      break;
    }
    out.push(`${event}: refused Conflict, stays ${phase}`);
  }
  return out;
};

/** What a walk reads of a proposal: its name, namespace, phase and whether it carries a revision. */
const seen = (p: Proposal | undefined) =>
  p && {
    name: p.metadata.name,
    namespace: p.metadata.namespace,
    phase: p.status.phase,
    revised: /^[1-9][0-9]*$/.test(p.metadata.resourceVersion),
  };

/** A proposal's revision, as a number. */
const revisionOf = (p: Proposal) => Number(p.metadata.resourceVersion);

export const PROPOSAL_WALKS: Readonly<Record<string, readonly Walk[]>> = {
  'proposals.factories': [
    { name: 'a store with none lists none', walk: ({ door }) => settled(door.proposals.factories()), says: [] },
    {
      name: 'each factory with a proposal, by name',
      walk: async ({ door }) => {
        await settled(door.proposals.create(aProposal('implementer-aaaaa', 'zeta')));
        await settled(door.proposals.create(aProposal('implementer-bbbbb', 'acme')));
        return settled(door.proposals.factories());
      },
      says: ['acme', 'zeta'],
    },
  ],
  'proposals.list': [
    { name: 'a factory with none lists none', walk: ({ door }) => settled(door.proposals.list('acme')), says: [] },
    {
      name: "a factory's own, by name",
      walk: async ({ door }) => {
        await settled(door.proposals.create(aProposal('implementer-bbbbb')));
        await settled(door.proposals.create(aProposal('shipper-aaaaa')));
        await settled(door.proposals.create(aProposal('implementer-ccccc', 'other')));
        return (await settled(door.proposals.list('acme'))).map((p) => p.metadata.name);
      },
      says: ['implementer-bbbbb', 'shipper-aaaaa'],
    },
    {
      name: 'REFUSED: a name that is no factory is Invalid',
      walk: ({ door }) => acted(door.proposals.list('No Factory')),
      says: { refused: 'Invalid' },
    },
  ],
  'proposals.listed': [
    {
      name: "a factory's own, at a revision at least each item's",
      walk: async ({ door }) => {
        await settled(door.proposals.create(aProposal('implementer-bbbbb')));
        const made = await settled(door.proposals.create(aProposal('shipper-aaaaa')));
        await settled(door.proposals.move(made, 'decline', kept(made), thisProcess()));
        const { items, revision } = await settled(door.proposals.listed('acme'));
        return { names: items.map((p) => p.metadata.name), atLeastEach: items.every((p) => revision >= revisionOf(p)) };
      },
      says: { names: ['implementer-bbbbb', 'shipper-aaaaa'], atLeastEach: true },
    },
    {
      name: 'a list reads rows alone: the Files of settled proposals are not read, and an applied one keeps its counts',
      walk: async ({ door, root }) => {
        const applied = await settled(door.proposals.create(aProposal('implementer-aaaaa')));
        const approved = await settled(door.proposals.move(applied, 'approve', kept(applied)));
        const claimed = await settled(door.proposals.move(approved, 'claim', kept(approved), thisProcess()));
        await settled(
          door.proposals.move(claimed, 'apply', { ...kept(claimed), before: [{ kind: 'Workflow', metadata: { name: 'dev' }, spec: WAS }] }),
        );
        const declined = await settled(door.proposals.create(aProposal('implementer-bbbbb')));
        await settled(door.proposals.move(declined, 'decline', kept(declined)));
        fs.rmSync(path.join(root, 'files'), { recursive: true, force: true });
        const { items } = await settled(door.proposals.listed('acme'));
        return items.map((p) => ({
          name: p.metadata.name,
          phase: p.status.phase,
          objects: p.spec.objects.map((o) => [o.kind, o.metadata.name, o.spec]),
          lines: p.status.changes.map((c) => (c as { lines?: unknown }).lines),
        }));
      },
      says: [
        {
          name: 'implementer-aaaaa',
          phase: 'applied',
          objects: [['Workflow', 'dev', undefined]],
          lines: [objectLines('Workflow', 'dev', 'update', WAS, { steps: [] })],
        },
        { name: 'implementer-bbbbb', phase: 'declined', objects: [['Workflow', 'dev', undefined]], lines: [undefined] },
      ],
    },
    {
      name: 'REFUSED: a name that is no factory is Invalid',
      walk: ({ door }) => acted(door.proposals.listed('No Factory')),
      says: { refused: 'Invalid' },
    },
  ],
  'proposals.inPhases': [
    { name: 'a factory with none lists none', walk: ({ door }) => settled(door.proposals.inPhases('acme', ['approved'])), says: [] },
    {
      name: "a factory's own in the phases asked, by name",
      walk: async ({ door }) => {
        await settled(door.proposals.create(aProposal('implementer-bbbbb')));
        const made = await settled(door.proposals.create(aProposal('shipper-aaaaa')));
        await settled(door.proposals.move(made, 'approve', kept(made)));
        await settled(door.proposals.create(aProposal('implementer-ccccc', 'other')));
        return {
          approved: (await settled(door.proposals.inPhases('acme', ['approved']))).map((p) => p.metadata.name),
          both: (await settled(door.proposals.inPhases('acme', ['approved', 'waiting']))).map((p) => p.metadata.name).sort(),
          none: await settled(door.proposals.inPhases('acme', [])),
        };
      },
      says: { approved: ['shipper-aaaaa'], both: ['implementer-bbbbb', 'shipper-aaaaa'], none: [] },
    },
    {
      name: 'REFUSED: a name that is no factory is Invalid',
      walk: ({ door }) => acted(door.proposals.inPhases('No Factory', ['approved'])),
      says: { refused: 'Invalid' },
    },
  ],
  'proposals.read': [
    { name: 'none where none is made', walk: ({ door }) => settled(door.proposals.read('acme', 'implementer-aaaaa')), says: undefined },
    {
      name: 'the proposal made, at its revision',
      walk: async ({ door }) => {
        await settled(door.proposals.create(aProposal('implementer-aaaaa')));
        return seen(await settled(door.proposals.read('acme', 'implementer-aaaaa')));
      },
      says: { name: 'implementer-aaaaa', namespace: 'acme', phase: 'waiting', revised: true },
    },
    {
      name: 'REFUSED: a name that is no proposal is Invalid',
      walk: ({ door }) => acted(door.proposals.read('acme', '../x')),
      says: { refused: 'Invalid' },
    },
  ],
  'proposals.create': [
    {
      name: 'made, and answered at its revision',
      walk: async ({ door }) => seen(await settled(door.proposals.create(aProposal('implementer-aaaaa')))),
      says: { name: 'implementer-aaaaa', namespace: 'acme', phase: 'waiting', revised: true },
    },
    {
      name: 'REFUSED: a name taken is AlreadyExists',
      walk: async ({ door }) => {
        await settled(door.proposals.create(aProposal('implementer-aaaaa')));
        return acted(door.proposals.create(aProposal('implementer-aaaaa')));
      },
      says: { refused: 'AlreadyExists' },
    },
    {
      name: 'REFUSED: one that names no namespace is Invalid',
      walk: ({ door }) => {
        const { namespace: _none, ...metadata } = aProposal('implementer-aaaaa').metadata;
        return acted(door.proposals.create({ ...aProposal('implementer-aaaaa'), metadata }));
      },
      says: { refused: 'Invalid' },
    },
    {
      name: 'REFUSED: one the model refuses is Invalid, and nothing is made',
      walk: async ({ door }) => {
        const p = aProposal('implementer-aaaaa');
        const broken = { ...p, status: { ...p.status, widens: 'yes' } } as unknown as Proposal;
        return [await acted(door.proposals.create(broken)), await settled(door.proposals.read('acme', 'implementer-aaaaa'))];
      },
      says: [{ refused: 'Invalid' }, undefined],
    },
    {
      name: 'REFUSED: one larger than a record holds (1.5 MiB) is Invalid, and nothing is made',
      walk: async ({ door }) => {
        const p = aProposal('implementer-aaaaa');
        const large = { ...p, status: { ...p.status, message: 'x'.repeat(1_572_864) } } satisfies Proposal;
        return [await acted(door.proposals.create(large)), await settled(door.proposals.read('acme', 'implementer-aaaaa'))];
      },
      says: [{ refused: 'Invalid' }, undefined],
    },
  ],
  'proposals.move': [
    {
      name: 'every phase is reached by events from waiting, and each event asked of it is answered as the machine answers',
      walk: async ({ door }) => {
        const answered: Record<string, readonly string[]> = {};
        for (const [phase, path] of Object.entries(PATHS)) {
          const name = `implementer-${phase.slice(0, 5)}`;
          let at = await settled(door.proposals.create(aProposal(name)));
          for (const event of path) at = await settled(door.proposals.move(at, event, kept(at), thisProcess()));
          const outcomes: string[] = [];
          for (const event of EVENTS) {
            const read = await settled(door.proposals.read('acme', name));
            if (read === undefined) throw new Error(`${name} is not there`);
            const asked = await acted(door.proposals.move(read, event, kept(read), thisProcess()));
            const after = await settled(door.proposals.read('acme', name));
            outcomes.push(
              'refused' in asked
                ? `${event}: refused ${asked.refused}, stays ${after?.status.phase}`
                : `${event}: ${asked.status.phase}, greater ${revisionOf(asked) > revisionOf(read)}`,
            );
            if (!('refused' in asked)) break;
          }
          answered[phase] = outcomes;
        }
        return answered;
      },
      says: Object.fromEntries(Object.keys(PATHS).map((phase) => [phase, expectedOutcomes(phase)])),
    },
    {
      name: 'REFUSED: one moved from a revision it is no longer at is Conflict, and what was written stands',
      walk: async ({ door }) => {
        const made = await settled(door.proposals.create(aProposal('implementer-aaaaa')));
        await settled(door.proposals.move(made, 'decline', kept(made), thisProcess()));
        const stale = await acted(door.proposals.move(made, 'approve', kept(made), thisProcess()));
        return [stale, (await settled(door.proposals.read('acme', 'implementer-aaaaa')))?.status.phase];
      },
      says: [{ refused: 'Conflict' }, 'declined'],
    },
    {
      name: 'REFUSED: one that names no revision is Invalid, and nothing is written',
      walk: async ({ door }) => {
        const made = await settled(door.proposals.create(aProposal('implementer-aaaaa')));
        const blind = { ...made, metadata: { ...made.metadata, resourceVersion: '' } };
        return [
          await acted(door.proposals.move(blind, 'decline', kept(made), thisProcess())),
          (await settled(door.proposals.read('acme', 'implementer-aaaaa')))?.status.phase,
        ];
      },
      says: [{ refused: 'Invalid' }, 'waiting'],
    },
    {
      name: 'REFUSED: one that is not there is NotFound',
      walk: ({ door }) => {
        const absent = aProposal('implementer-aaaaa');
        return acted(door.proposals.move({ ...absent, metadata: { ...absent.metadata, resourceVersion: '1' } }, 'decline', kept(absent)));
      },
      says: { refused: 'NotFound' },
    },
    {
      name: 'a claim writes this process as its holder, and a move out of applying drops it',
      walk: async ({ door }) => {
        const made = await settled(door.proposals.create(aProposal('implementer-aaaaa')));
        const approved = await settled(door.proposals.move(made, 'approve', kept(made), thisProcess()));
        const claimed = await settled(door.proposals.move(approved, 'claim', kept(approved), thisProcess()));
        const ended = await settled(door.proposals.move(claimed, 'apply', kept(claimed), thisProcess()));
        return [
          approved.status.applyingBy === undefined,
          claimed.status.applyingBy?.pid === process.pid,
          ended.status.applyingBy === undefined,
        ];
      },
      says: [true, true, true],
    },
  ],
};

/**
 * The proposals of the factory `factory` the store at `root` holds, by name, read through the rooted Proposal door.
 * @param root The store's root folder.
 * @param factory The factory read.
 */
export const proposalsHeld = async (root: string, factory: string) =>
  (
    await Effect.runPromise(
      Effect.provideService(
        Effect.flatMap(ProposalDoor, (door) => door.proposals.list(factory)),
        StoreRoot,
        root,
      ),
    )
  ).map((p) => p.metadata.name);

/**
 * The proposal `name` of the factory `factory` the store at `root` holds, read through the rooted Proposal door; a test fails where none
 * is.
 * @param root The store's root folder.
 * @param factory The factory read.
 * @param name The proposal read.
 */
export const proposalHeld = async (root: string, factory: string, name: string) => {
  const read = await Effect.runPromise(
    Effect.provideService(
      Effect.flatMap(ProposalDoor, (door) => door.proposals.read(factory, name)),
      StoreRoot,
      root,
    ),
  );
  if (read === undefined) throw new Error(`${factory} holds no proposal ${name}`);
  return read;
};
