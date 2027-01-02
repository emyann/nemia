/**
 * The place model: the kind of place a run's work is on, named (decisions Q8, Q16, Q20, and decision 9's `PlaceKind`, the step key's
 * words). The runtime holds Mount and the backend; PlaceKind is the orchestrator's, the closed set the run records hold: a git run's,
 * which a record with no `place` is, and a folder run's, listed once in record.ts (`PLACE_KINDS`), a pure file
 * the package's entries reach. An attribute of a run, not an entity, so the diagram has no part of the place's.
 * Beside it, what a place answers of where branches stand, as the store keeps it (`StandingSchema`).
 * The follow-up intent renames the place to the runtime's mount (place → mount); until then it is the place's own word.
 */
import { Schema, SchemaTransformation } from 'effect';
import { PLACE_KINDS } from '../record/record.ts';
import type { Standing } from './place.ts';

/** The kind of place a run's work is on: `git`, branches of a repository, or `folder`, folders the run makes. */
export const PlaceKind = Schema.Literals(PLACE_KINDS).annotate({ identifier: 'PlaceKind' });
export type PlaceKind = typeof PlaceKind.Type;

const Count = Schema.NullOr(Schema.Int);

const Tips = Schema.Record(Schema.String, Schema.String);

const BranchesStood = Schema.Array(
  Schema.Struct({
    branch: Schema.String,
    tip: Schema.NullOr(Schema.String),
    onBase: Schema.Literals(['yes', 'no', 'unknown']),
    pastBase: Schema.NullOr(Schema.Boolean),
    ahead: Count,
  }),
);

const StandingNow = Schema.Struct({ tips: Tips, branches: BranchesStood });

/** An answer a former nemia kept, its `tips` written `heads`, read as `tips`. */
const StandingFormer = Schema.Struct({ heads: Tips, branches: BranchesStood }).pipe(
  Schema.decodeTo(
    StandingNow,
    SchemaTransformation.transform({
      decode: ({ heads, branches }) => ({ tips: heads, branches }),
      encode: ({ tips, branches }) => ({ heads: tips, branches }),
    }),
  ),
);

/**
 * What `standing` answers (`Standing`), as the store keeps each answer (`standing.store.ts`): an answer a former nemia kept with
 * its `tips` as `heads` is read as `tips`, since what was kept outlives the rename.
 */
export const StandingSchema = Schema.Union([StandingNow, StandingFormer]) satisfies Schema.Schema<Standing>;
