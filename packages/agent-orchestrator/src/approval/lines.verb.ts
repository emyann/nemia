/**
 * The lines a list of proposals serves beside each change (`ProposalListed`), counted when the list is read by the one diff the page
 * draws (`objectLines`, objects' `src/proposal-diff.ts`): against the objects as they stood before an applied proposal applied
 * (`status.before`), against the definitions as they stand now (`currentOf`) for one still to apply, and not at all for one put aside or
 * failed (`countedAgainst`). Nothing is stored in a record: a count is worked out here and kept in a process's memory by revision.
 */
import { Context, Effect, Layer } from 'effect';
import {
  RESOURCE_PLURALS,
  countedAgainst,
  objectLines,
  type ObjectLines,
  type Proposal,
  type ProposalChange,
  type ProposedObject,
} from 'objects';
import { currentOf, type ProposalPlace } from '../propose/current.verb.ts';

/** What a process keeps of a proposal's counts: the record's revision, the versions of the definitions it was counted against, the counts. */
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

/** The object of `proposal` that `change` names, as its page finds it. */
const objectOf = (proposal: Proposal, change: ProposalChange): ProposedObject | undefined =>
  proposal.spec.objects.find((o) => RESOURCE_PLURALS[o.kind] === change.resource && o.metadata.name === change.name);

/** What each change of a proposal is set against now: its definition's version and spec, or undefined where there is none to set it against. */
type Nows = readonly ({ readonly version: string; readonly spec: unknown } | undefined)[];

/**
 * The definitions each change of `proposal` is set against as they stand now (`currentOf`), in its order: undefined for a change that
 * makes its object, and for one whose definition cannot be read.
 */
const nowsOf = (place: ProposalPlace, factory: string, proposal: Proposal) =>
  Effect.gen(function* () {
    const nows: Nows[number][] = [];
    for (const change of proposal.status.changes) {
      const object = objectOf(proposal, change);
      if (object === undefined || change.verb === 'create') {
        nows.push(undefined);
        continue;
      }
      const read = yield* Effect.result(currentOf(place, factory, object.kind, change.name));
      nows.push(read._tag === 'Success' ? { version: read.success.version ?? '-', spec: read.success.spec } : undefined);
    }
    return nows;
  });

/**
 * The lines of each change of `proposal`, in its order, against `before` (the proposal's kept objects) or `nows`: undefined for a
 * change whose object cannot be found, or whose definition could not be read.
 */
const linesOf = (proposal: Proposal, nows: Nows | undefined) =>
  proposal.status.changes.map((change, at): ObjectLines | undefined => {
    const object = objectOf(proposal, change);
    if (object === undefined) return undefined;
    if (nows === undefined) {
      const kept = proposal.status.before?.find((b) => b.kind === object.kind && b.metadata.name === change.name)?.spec;
      return objectLines(object.kind, change.name, change.verb, kept, object.spec);
    }
    if (change.verb === 'create') return objectLines(object.kind, change.name, change.verb, undefined, object.spec);
    const now = nows[at];
    return now === undefined ? undefined : objectLines(object.kind, change.name, change.verb, now.spec, object.spec);
  });

/**
 * `proposals` of `factory` with each change's lines, where its proposal is counted (`countedAgainst`): from the memo where its
 * record's revision, and the versions of the definitions it is counted against, are those it was counted at.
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
    if (side === 'none') {
      memo?.delete(key);
      out.push(proposal);
      continue;
    }
    const revision = proposal.metadata.resourceVersion;
    const row = memo?.get(key);
    const nows = side === 'now' ? yield* nowsOf(place, factory, proposal) : undefined;
    const versions = (nows ?? []).map((n) => n?.version ?? '?').join(',');
    const lines = row?.revision === revision && row.versions === versions ? row.lines : linesOf(proposal, nows);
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
