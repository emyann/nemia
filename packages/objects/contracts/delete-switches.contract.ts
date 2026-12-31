/**
 * The choices of a delete (objects, src/delete-switches.ts), the same at a shell (`nemia delete --products keep --cancel-runs
 * --delete-branches --force-unmerged`), on the MCP port (`delete`'s `products`, `cancelRuns`, `deleteBranches` and `forceUnmerged`) and in
 * the board's two dialogs: which of them the kind deleted takes (`deleteSwitchesOf`), and what becomes of the files its steps produced
 * where nobody said (`productsFateOf`). A choice is refused before anything is asked of the api, since the delete of another kind would
 * drop one it does not take and remove the object all the same.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The kind deleted, as its choices go: a run, a factory, or any other, which takes none. */
export type DeletedKind = 'Run' | 'Factory' | 'other';

/** What becomes of the files the steps produced: they stay, listed as files whose run is gone, or they go with their run. */
export type ProductsFate = 'keep' | 'delete';

/** The choices given: `products` null where nobody said. */
export type DeleteSwitches = {
  readonly deleteBranches: boolean;
  readonly forceUnmerged: boolean;
  readonly products: ProductsFate | null;
  readonly cancelRuns: boolean;
};

/**
 * Why they are refused, the first that holds in this order: a branch switch given to a kind that is no run (`runs-only`), the runs'
 * cancelling asked of a kind that is no factory (`factories-only`), the files' fate given to a kind that has none (`no-products`), or a
 * force beside no delete of branches (`forced-alone`).
 */
export type DeleteSwitchesVerdict = 'taken' | 'runs-only' | 'factories-only' | 'no-products' | 'forced-alone';

/** Whether a switch about branches was given. */
const ofBranches = (switches: DeleteSwitches) => switches.deleteBranches || switches.forceUnmerged;

const deleteSwitchesOfSpec = spec<(kind: DeletedKind, switches: DeleteSwitches) => DeleteSwitchesVerdict>({
  ensures: {
    noneIsTaken: {
      description: 'A delete given no choice is taken, whatever its kind',
      condition: ({ input: [, switches], output }) =>
        ofBranches(switches) || switches.cancelRuns || switches.products !== null || output === 'taken',
    },
    anotherKindRefused: {
      description: 'A branch switch given to a kind that is no run is refused as a run alone takes it, and none given to a run is',
      condition: ({ input: [kind, switches], output }) => (output === 'runs-only') === (kind !== 'Run' && ofBranches(switches)),
    },
    cancelIsAFactorys: {
      description: 'Cancelling the unfinished runs is refused exactly where the kind is no factory, a branch switch refused first',
      condition: ({ input: [kind, switches], output }) =>
        (output === 'factories-only') === (switches.cancelRuns && kind !== 'Factory' && !(kind === 'other' && ofBranches(switches))),
    },
    productsOfEither: {
      description: 'What becomes of the files is refused only of a kind that is neither a run nor a factory',
      condition: ({ input: [kind, switches], output }) =>
        (output === 'no-products') === (kind === 'other' && switches.products !== null && !ofBranches(switches) && !switches.cancelRuns),
    },
    forceNeedsBranches: {
      description: "A run's unmerged branches are forced only beside the delete of its branches, and nothing else is refused so",
      condition: ({ input: [kind, switches], output }) =>
        (output === 'forced-alone') === (kind === 'Run' && switches.forceUnmerged && !switches.deleteBranches && !switches.cancelRuns),
    },
  },
});

/** `deleteSwitchesOf`'s type, which src/delete-switches.ts takes. */
export type DeleteSwitchesOf = Implementation<typeof deleteSwitchesOfSpec>;

const productsFateOfSpec = spec<(kind: 'Run' | 'Factory', asked: ProductsFate | null) => ProductsFate>({
  ensures: {
    askedIsDone: {
      description: 'What was asked of the files is what is done, whatever is deleted',
      condition: ({ input: [, asked], output }) => asked === null || output === asked,
    },
    aRunTakesItsFiles: {
      description: 'A run deleted with nothing said of its files takes them with it',
      condition: ({ input: [kind, asked], output }) => asked !== null || kind !== 'Run' || output === 'delete',
    },
    aFactoryLeavesThem: {
      description: 'A factory deleted with nothing said keeps the files of its runs, which a person has not looked at one by one',
      condition: ({ input: [kind, asked], output }) => asked !== null || kind !== 'Factory' || output === 'keep',
    },
  },
});

/** `productsFateOf`'s type, which src/delete-switches.ts takes. */
export type ProductsFateOf = Implementation<typeof productsFateOfSpec>;
