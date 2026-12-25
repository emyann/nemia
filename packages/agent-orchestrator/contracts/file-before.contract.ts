/**
 * Which file is the before of a picture a closeout named (agent-orchestrator, src/file-before/file-before.ts), in two decisions the run
 * page, `nemia step`, `nemia decide` and the closeout handed to the next step all read alike.
 *
 * `beforeBy` says by what one named file has a before: what its step said, else the same path at the run's base where the two differ, else
 * the name (`x-before` beside `x-after`). It is given facts alone, read by the store: whether the file is a picture the run has, how the
 * step's own word stands, how the base stands at the path, and whether its closeout names an `x-before` for it.
 *
 * `beforesTaken` keeps, of every before so claimed in one closeout, those that make pairs: one before for one after, no file its own
 * before, and none both. Its caller claims in the rule's order (every before a step said, then every one at the base, then every one by
 * name), and the first to claim a file keeps it, so a guess never takes one a step said. A claim is judged against every one before it,
 * kept or not.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/**
 * How the step's own word on a file's before stands: `none`, it said nothing; `read`, the before it named is a picture that can be served;
 * `unread`, it is not: neither the closeout nor the base has it, it is no picture, or the place was not heard.
 */
export type BeforeSaid = 'none' | 'read' | 'unread';

/**
 * How the run's base stands at a file's own path: `differs`, it has a picture there whose bytes are not the file's; `same`, whose bytes
 * are; `none`, it has none there, the file has no path in the repository, the run has no base, or the place was not heard.
 */
export type AtBase = 'differs' | 'same' | 'none';

/** One named file as its before is looked for: whether it is a picture the run has, and how each of the three ways stands. */
export type NamedFileLooked = {
  readonly picture: boolean;
  readonly said: BeforeSaid;
  readonly atBase: AtBase;
  readonly named: boolean;
};

/** By what a file has a before: `said`, its step said so; `base`, its own path at the base; `name`, `x-before`; or `none`, a file alone. */
export type BeforeBy = 'said' | 'base' | 'name' | 'none';

const beforeBySpec = spec<(file: NamedFileLooked) => BeforeBy>({
  ensures: {
    onlyAPicture: {
      description: 'A file that is no picture the run has is given no before',
      condition: ({ input: [file], output }) => file.picture || output === 'none',
    },
    theStepIsFirst: {
      description: 'A picture has the before its step said exactly where that one can be read, whatever the base and the names say',
      condition: ({ input: [file], output }) => (output === 'said') === (file.picture && file.said === 'read'),
    },
    unreadIsAPictureAlone: {
      description: 'Where the before a step said cannot be read, none is guessed in its place: the picture is alone',
      condition: ({ input: [file], output }) => file.said !== 'unread' || output === 'none',
    },
    theBaseIsSecond: {
      description: 'A picture its step said nothing of has its own path at the base as its before exactly where the two differ',
      condition: ({ input: [file], output }) =>
        (output === 'base') === (file.picture && file.said === 'none' && file.atBase === 'differs'),
    },
    theNameIsLast: {
      description: 'A picture has x-before by its name exactly where its step said nothing and the base gives none that differs',
      condition: ({ input: [file], output }) =>
        (output === 'name') === (file.picture && file.said === 'none' && file.atBase !== 'differs' && file.named),
    },
  },
});

/** `beforeBy`'s type, which src/file-before/file-before.ts takes. */
export type BeforeByOf = Implementation<typeof beforeBySpec>;

/** Where a before is read: another file the same `closeout` named, or a path of the repository at the run's `base`. */
export type BeforeFrom = 'closeout' | 'base';

/**
 * One before claimed: the file it is the before of (`after`), and the before's own path (`before`) where it is read (`from`). A closeout's
 * file is said by its path from the step's folder, on either side, and a file at the base by its path from the repository's root.
 */
export type BeforeClaim = { readonly after: string; readonly before: string; readonly from: BeforeFrom };

/** Whether a claim is of a closeout's file as its own before: no pair. A file's own path at the base is another file. */
const isOwn = (c: BeforeClaim) => c.from === 'closeout' && c.before === c.after;

/** Whether two claims are of one before: the same path, read at the same place. */
const oneBefore = (a: BeforeClaim, b: BeforeClaim) => a.before === b.before && a.from === b.from;

/** Whether the closeout's file that is `a`'s before is the after of `b`. */
const isAfterOf = (a: BeforeClaim, b: BeforeClaim) => a.from === 'closeout' && a.before === b.after;

/** Whether two claims cannot both be pairs: one after, one before, or a file that would be the one's before and the other's after. */
const clash = (a: BeforeClaim, b: BeforeClaim) => a.after === b.after || oneBefore(a, b) || isAfterOf(a, b) || isAfterOf(b, a);

const beforesTakenSpec = spec<(claims: readonly BeforeClaim[]) => readonly BeforeClaim[]>({
  ensures: {
    onlyWhatWasClaimed: {
      description: 'Every pair is one that was claimed',
      condition: ({ input: [claims], output }) =>
        output.every((o) => claims.some((c) => c.after === o.after && c.before === o.before && c.from === o.from)),
    },
    noneItsOwn: {
      description: 'No file a closeout named is its own before',
      condition: ({ output }) => output.every((o) => !isOwn(o)),
    },
    oneBeforeForOneAfter: {
      description: 'No file has two befores, and no before is of two files',
      condition: ({ output }) =>
        output.every((o, i) => output.every((p, j) => j <= i || (p.after !== o.after && !oneBefore(o, p)))),
    },
    noneIsBoth: {
      description: 'No file is the before of one and the after of another',
      condition: ({ output }) => output.every((o) => output.every((p) => !isAfterOf(o, p))),
    },
    leftOnlyForAnEarlierClaim: {
      description:
        'A claim is left out only where it is of a file as its own before, or cannot stand beside one claimed earlier: what a step said is never given up for a guess',
      condition: ({ input: [claims], output }) =>
        claims.every(
          (c, i) =>
            isOwn(c) ||
            output.some((o) => o.after === c.after && o.before === c.before && o.from === c.from) ||
            claims.some((d, j) => j < i && !isOwn(d) && clash(d, c)),
        ),
    },
  },
});

/** `beforesTaken`'s type, which src/file-before/file-before.ts takes. */
export type BeforesTakenOf = Implementation<typeof beforesTakenSpec>;
