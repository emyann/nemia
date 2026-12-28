/**
 * The names a watch asks of its own list (`ListedNames`): a change of the runs names each run that moved, so the watch reads those runs
 * alone, through the list's own handler, its judgement of the caller, its namespace and its selectors. Given in the request's context by
 * the mount (`serve.ts`) and read by the list's handler (`runs.ts`), never a key of the endpoint's query, which the document would tell
 * every client. None for any request but such a read of a watch.
 */
import { Context } from 'effect';

/** The names a list keeps to, or undefined where it lists whatever its query asks. */
export const ListedNames = Context.Reference<readonly string[] | undefined>('api/ListedNames', { defaultValue: () => undefined });
