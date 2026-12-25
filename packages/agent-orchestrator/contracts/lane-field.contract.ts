/**
 * Which field of a closeout a lane of a workflow's graph hands on (agent-orchestrator, src/summary/input-graph/input-graph.ts,
 * `laneField`). A node that acts once for each item of a list (`forEach: spec.parts`) or routes by a table (`route.from:
 * spec.handsOver`) reads one field of what another node, its maker, signed off with. The lane that brings it that field is the one from
 * the maker where it waits on the maker, and otherwise each lane from a node that comes after the maker, as a condition between the two.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The field a node reads, and the node that makes it. */
export type FieldRead = { readonly field: string; readonly maker: string };

/**
 * One lane into the node, an `after` or a `route` edge: the node it leaves, whether that node comes after the maker, directly or through
 * others, and whether the node it enters waits on the maker by name.
 */
export type LaneIn = { readonly from: string; readonly followsMaker: boolean; readonly waitsOnMaker: boolean };

const laneFieldSpec = spec<(read: FieldRead | null, lane: LaneIn) => string | null>({
  /** A lane from the maker is a wait on the maker, and no node comes after itself: a workflow has no cycle of waits. */
  requires: ({ input: [read, lane] }) => read === null || lane.from !== read.maker || (lane.waitsOnMaker && !lane.followsMaker),
  ensures: {
    nothingReadNothingHandedOn: {
      description: 'A lane into a node that reads no field hands none on',
      condition: ({ input: [read], output }) => read !== null || output === null,
    },
    theMakersLaneHandsItOn: {
      description: "The lane from the maker hands on the field the node reads, by the field's own name",
      condition: ({ input: [read, lane], output }) => read === null || lane.from !== read.maker || output === read.field,
    },
    aLanePastTheMakerHandsItOn: {
      description: 'Where the node does not wait on the maker by name, a lane from a node that comes after the maker hands the field on',
      condition: ({ input: [read, lane], output }) =>
        read === null || lane.from === read.maker || lane.waitsOnMaker || !lane.followsMaker || output === read.field,
    },
    noOtherLaneBesideTheMakers: {
      description: "Where the node waits on the maker by name, no lane but the maker's hands the field on",
      condition: ({ input: [read, lane], output }) => read === null || lane.from === read.maker || !lane.waitsOnMaker || output === null,
    },
    noLaneThatNeverMetTheMaker: {
      description: 'A lane from a node that is not the maker and does not come after it hands nothing on',
      condition: ({ input: [read, lane], output }) => read === null || lane.from === read.maker || lane.followsMaker || output === null,
    },
  },
});

/** `laneField`'s type, which src/summary/input-graph/input-graph.ts takes. */
export type LaneField = Implementation<typeof laneFieldSpec>;
