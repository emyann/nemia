/**
 * What a run of the board's stories does with their approved pictures (apps/web, `test/e2e/stories/storiesRun.ts`, `storiesRunOf`,
 * which `test/e2e/stories/pinned.ts` asks before it starts anything): it compares each story against its picture, runs with no comparison,
 * draws the pictures that differ as candidates beside the approved ones, or redraws the approved pictures in place, or it is refused.
 *
 * A picture is the change's only in the pinned place (Ubuntu 24.04 on x64, the lockfile's Chromium); elsewhere it would be the
 * machine's. CI judges pictures, so it never writes an approved one. A redraw writes over what the stories are compared against, so
 * it is of the story files a person named, never of every story by a bare command; and never beside a candidate, which a run is
 * compared against in the approved picture's stead and an approval would move over the picture just redrawn.
 *
 * The facts are read by the caller, never here: what the arguments ask, whether this machine is the pinned place, whether this runs under
 * CI (`CI` set), whether a story file is named, and whether the tree holds a candidate (a `.png` under `test/candidates`).
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** What a run is asked and where it stands. */
export type StoriesAsk = {
  /** What the run is asked to draw: nothing, the pictures that differ as candidates, or the approved pictures in place. */
  readonly draws: 'nothing' | 'candidates' | 'in-place';
  /** Whether this machine is the pinned place. */
  readonly pinned: boolean;
  /** Whether this runs under CI. */
  readonly ci: boolean;
  /** Whether at least one story file is named. */
  readonly named: boolean;
  /** Whether the tree holds a candidate picture. */
  readonly held: boolean;
};

/**
 * Why a run is refused: it would write an approved picture under CI, this is not the pinned place, a redraw names no story file, or the
 * tree holds a candidate.
 */
export type StoriesRefusal = 'ci-writes' | 'unpinned' | 'unnamed' | 'candidate-held';

/** What the run does. */
export type StoriesRun =
  | { readonly kind: 'compare' }
  | { readonly kind: 'uncompared' }
  | { readonly kind: 'candidates' }
  | { readonly kind: 'redraw' }
  | { readonly kind: 'refused'; readonly because: StoriesRefusal };

/** Whether the run is refused for `because`. */
const refusedFor = (run: StoriesRun, because: StoriesRefusal) => run.kind === 'refused' && run.because === because;

const storiesRunSpec = spec<(ask: StoriesAsk) => StoriesRun>({
  ensures: {
    redrawsExactlyWhen: {
      description:
        'Approved pictures are redrawn exactly when that is asked, in the pinned place, outside CI, of named story files, with no candidate held',
      condition: ({ input: [ask], output }) =>
        (output.kind === 'redraw') === (ask.draws === 'in-place' && ask.pinned && !ask.ci && ask.named && !ask.held),
    },
    ciNeverRedraws: {
      description: 'A redraw is refused as a write under CI exactly when it is asked there, wherever CI runs',
      condition: ({ input: [ask], output }) => refusedFor(output, 'ci-writes') === (ask.draws === 'in-place' && ask.ci),
    },
    unpinnedRefusedExactly: {
      description:
        'Off the pinned place a run that draws, or that CI counts on to compare, is refused for the place, a redraw under CI being refused as a write',
      condition: ({ input: [ask], output }) =>
        refusedFor(output, 'unpinned') === (!ask.pinned && (ask.draws === 'in-place' ? !ask.ci : ask.draws === 'candidates' || ask.ci)),
    },
    unnamedRefusedExactly: {
      description: 'A redraw that could run here is refused for naming no story file exactly when it names none',
      condition: ({ input: [ask], output }) =>
        refusedFor(output, 'unnamed') === (ask.draws === 'in-place' && ask.pinned && !ask.ci && !ask.named),
    },
    heldRefusedExactly: {
      description: 'A redraw of named files that could run here is refused for a candidate exactly when the tree holds one',
      condition: ({ input: [ask], output }) =>
        refusedFor(output, 'candidate-held') === (ask.draws === 'in-place' && ask.pinned && !ask.ci && ask.named && ask.held),
    },
    drawsCandidatesExactlyWhen: {
      description: 'Candidates are drawn exactly when they are asked for in the pinned place',
      condition: ({ input: [ask], output }) => (output.kind === 'candidates') === (ask.draws === 'candidates' && ask.pinned),
    },
    comparesExactlyWhen: {
      description: 'A run asked to draw nothing compares exactly when it is in the pinned place',
      condition: ({ input: [ask], output }) => (output.kind === 'compare') === (ask.draws === 'nothing' && ask.pinned),
    },
    uncomparedOnlyOffCi: {
      description: "A run compares nothing exactly when it draws nothing, off the pinned place and outside CI, on a person's machine",
      condition: ({ input: [ask], output }) => (output.kind === 'uncompared') === (ask.draws === 'nothing' && !ask.pinned && !ask.ci),
    },
  },
});
export type StoriesRunOf = Implementation<typeof storiesRunSpec>;
