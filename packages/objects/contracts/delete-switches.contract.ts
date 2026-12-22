/**
 * Whether the switches of a delete that remove a run's branches may be given (objects, src/delete-switches.ts, `deleteSwitchesOf`), the
 * same at a shell (`nemia delete --delete-branches --force-unmerged`) and on the MCP port (`delete`'s `deleteBranches` and
 * `forceUnmerged`): they are a run's alone, and forcing the unmerged branches goes beside deleting the branches at all. Refused before
 * anything is asked of the api, since the delete of another kind would drop a switch it does not take and remove the object all the same.
 */
import { type Implementation, spec } from '@emyann/tsverify';

/** The switches given. */
export type DeleteSwitches = { readonly deleteBranches: boolean; readonly forceUnmerged: boolean };

/** Why they are refused: given to a kind that is no run (`runs-only`), or a force beside no delete of branches (`forced-alone`). */
export type DeleteSwitchesVerdict = 'taken' | 'runs-only' | 'forced-alone';

/** Whether any switch was given. */
const given = (switches: DeleteSwitches) => switches.deleteBranches || switches.forceUnmerged;

const deleteSwitchesOfSpec = spec<(run: boolean, switches: DeleteSwitches) => DeleteSwitchesVerdict>({
  ensures: {
    noneIsTaken: {
      description: 'A delete given no switch is taken, whatever its kind',
      condition: ({ input: [, switches], output }) => given(switches) || output === 'taken',
    },
    anotherKindRefused: {
      description: 'A switch given to a kind that is no run is refused as a run alone takes it, and none given to a run is',
      condition: ({ input: [run, switches], output }) => (output === 'runs-only') === (!run && given(switches)),
    },
    forceNeedsBranches: {
      description: "A run's unmerged branches are forced only beside the delete of its branches, and nothing else is refused so",
      condition: ({ input: [run, switches], output }) =>
        (output === 'forced-alone') === (run && switches.forceUnmerged && !switches.deleteBranches),
    },
    branchesOfARunTaken: {
      description: 'A delete of a run and its branches is taken, the unmerged ones forced or not',
      condition: ({ input: [run, switches], output }) => !run || !switches.deleteBranches || output === 'taken',
    },
  },
});

/** `deleteSwitchesOf`'s type, which src/delete-switches.ts takes. */
export type DeleteSwitchesOf = Implementation<typeof deleteSwitchesOfSpec>;
