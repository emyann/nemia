/**
 * The lines a list of proposals serves beside each change (`ProposalListed`), counted by the one diff the page draws (`objectLines`,
 * objects' `src/proposal-diff.ts`): against the objects as they stood before an applied proposal applied (`status.before`), against the
 * definitions as they stand now (`currentOf`) for one still to apply, and not at all for one put aside or failed (`countedAgainst`).
 * Those against `before` never change, so the Proposal door stores them when the proposal applies and its list serves them with the row
 * (`proposal_objects`): nothing is counted here. Those against the definitions now are worked out here, from the proposal read whole
 * where they are not in the process's memory, kept there by revision.
 */
import { Context, Effect, Layer } from 'effect';
import {
  RESOURCE_PLURALS,
  countedAgainst,
  fieldChanges,
  objectLines,
  proposedOf,
  type ObjectLines,
  type Proposal,
  type ProposalChange,
} from 'objects';
import { asSent, currentOf, type ProposalPlace } from '../propose/current.verb.ts';
import { ProposalDoor } from '../proposal/proposal.store.ts';

/** What a process keeps of a proposal's counts: the record's revision, the versions of the definitions counted against, the counts. */
type LinesRow = { readonly revision: string | undefined; readonly versions: string; readonly lines: readonly (ObjectLines | undefined)[] };

/**
 * The counts this process keeps for each listed proposal, a `Context.Reference` whose default is none: a proposal's counts by its key,
 * as they stood at its record's revision and, for a proposal counted against the definitions now, at their versions. A row is checked
 * against the record's revision and the definitions' versions on every read, so the memo never answers for a write it did not see; it
 * holds numbers and versions, never a spec, and is in memory alone. A process given none counts on every read and keeps nothing.
 */
export const ProposalLines = Context.Reference<Map<string, LinesRow> | undefined>('agent-orchestrator/ProposalLines', {
  defaultValue: () => undefined,
});

/** One memo of the proposals' counts for a process, made by its layer: the api gives one per app. */
export const proposalLinesLayer = () => Layer.sync(ProposalLines, () => new Map<string, LinesRow>());

/** What of a proposal its diff reads: its objects and its changes. One made and not yet filed has both. */
type Diffed = { readonly spec: Pick<Proposal['spec'], 'objects'>; readonly status: Pick<Proposal['status'], 'changes'> };

/** The object of `proposal` that `change` names, as its page finds it. */
const objectOf = (proposal: Diffed, change: ProposalChange) =>
  proposal.spec.objects.find((o) => RESOURCE_PLURALS[o.kind] === change.resource && o.metadata.name === change.name);

/** What each change of a proposal is set against now: its definition's version and spec, or undefined where there is none. */
type Nows = readonly ({ readonly version: string; readonly spec: unknown } | undefined)[];

/**
 * The definitions each change of `proposal` is set against as they stand now (`currentOf`), in its order: undefined for a change that
 * makes its object, and for one whose definition cannot be read.
 */
const nowsOf = (place: ProposalPlace, factory: string, proposal: Diffed) =>
  Effect.gen(function* () {
    const nows: Nows[number][] = [];
    for (const change of proposal.status.changes) {
      const object = objectOf(proposal, change);
      if (object === undefined || change.verb === 'create') {
        nows.push(undefined);
        continue;
      }
      const read = yield* Effect.result(currentOf(place, factory, object.kind, change.name));
      nows.push(
        read._tag === 'Success'
          ? {
              version: read.success.version ?? '-',
              spec: yield* Effect.orElseSucceed(
                asSent(place, factory, object.kind, change.name, read.success.spec, object.spec),
                () => read.success.spec,
              ),
            }
          : undefined,
      );
    }
    return nows;
  });

/**
 * Each change of `proposal`, in its order, with the fields it changes against the definitions as they stand now (`fieldChanges`, the
 * diff its page draws): its object's kind and name, its verb, what it does to access, and its fields, null where its object cannot be
 * found or its definition cannot be read. What a gate shows of a definition item before anyone answers (`judged.verb.ts`).
 * @param place Where the definitions are read.
 * @param factory The factory the proposal is in.
 * @param proposal The proposal, filed or only made.
 */
export const changesDiffed = Effect.fn('changesDiffed')(function* (place: ProposalPlace, factory: string, proposal: Diffed) {
  const nows = yield* nowsOf(place, factory, proposal);
  return proposal.status.changes.flatMap((change, at) => {
    const object = objectOf(proposal, change);
    if (object === undefined) return [];
    const before = nows[at]?.spec;
    const read = change.verb === 'create' || nows[at] !== undefined;
    const after = change.verb === 'delete' ? undefined : proposedOf(object.kind, before, object.spec);
    return [
      {
        kind: object.kind,
        name: change.name,
        verb: change.verb,
        access: change.access,
        fields: read ? fieldChanges(object.kind, change.name, before, after) : null,
      },
    ];
  });
});

/**
 * The lines of each change of `proposal`, in its order, against `nows`: undefined for a change whose object cannot be found, or whose
 * definition could not be read.
 */
const linesOf = (proposal: Proposal, nows: Nows) =>
  proposal.status.changes.map((change, at) => {
    const object = objectOf(proposal, change);
    if (object === undefined) return undefined;
    if (change.verb === 'create') return objectLines(object.kind, change.name, change.verb, undefined, object.spec);
    const now = nows[at];
    return now === undefined ? undefined : objectLines(object.kind, change.name, change.verb, now.spec, object.spec);
  });

/**
 * `proposals` of `factory` with each change's lines, where its proposal is counted against the definitions now (`countedAgainst`): from
 * the memo where its revision, and the versions of the definitions it is counted against, are those it was counted at, else from the
 * proposal read whole. A proposal counted against `before` carries its lines already, as the door lists it.
 * @param place Where the definitions are read: the store's root.
 * @param factory The factory the proposals are in.
 * @param proposals The proposals as the store reads them.
 */
export const proposalsCounted = Effect.fn('proposalsCounted')(function* (
  place: ProposalPlace,
  factory: string,
  proposals: readonly Proposal[],
) {
  const memo = yield* ProposalLines;
  const out: Proposal[] = [];
  for (const proposal of proposals) {
    const key = `${factory}/${proposal.metadata.name}`;
    const side = countedAgainst({ phase: proposal.status.phase, beforeKept: proposal.status.before !== undefined });
    if (side !== 'now') {
      memo?.delete(key);
      out.push(proposal);
      continue;
    }
    const revision = proposal.metadata.resourceVersion;
    const row = memo?.get(key);
    const nows = yield* nowsOf(place, factory, proposal);
    const versions = nows.map((n) => n?.version ?? '?').join(',');
    const lines =
      row?.revision === revision && row.versions === versions
        ? row.lines
        : linesOf((yield* (yield* ProposalDoor).proposals.read(factory, proposal.metadata.name)) ?? proposal, nows);
    if (lines !== row?.lines) memo?.set(key, { revision, versions, lines });
    out.push({
      ...proposal,
      status: {
        ...proposal.status,
        changes: proposal.status.changes.map((c, at) => ({ ...c, ...(lines[at] ? { lines: lines[at] } : {}) })),
      },
    });
  }
  return out;
});
