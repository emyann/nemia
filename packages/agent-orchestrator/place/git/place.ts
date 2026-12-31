/**
 * The git place: what a place answers (`Place` in `src/place/place.store.ts`), answered by running git. `gitPlace` holds nothing between
 * questions: each one is a verb's body (`verbs/`) run over git by `answered` or `answeredNow` (`git.ts`), within the verb's deadline.
 */
import { readable } from './asked.ts';
import { declared } from './declared.ts';
import { answered, answeredNow, type Asked, type Asking, type Reply } from './git.ts';
import { beside } from './verbs/beside.ts';
import { changed } from './verbs/changed.ts';
import { clone } from './verbs/clone.ts';
import { exported } from './verbs/export.ts';
import { fetch } from './verbs/fetch.ts';
import { follow } from './verbs/follow.ts';
import { handoff } from './verbs/handoff.ts';
import { init } from './verbs/init.ts';
import { inventory } from './verbs/inventory.ts';
import { list } from './verbs/list.ts';
import { locate } from './verbs/locate.ts';
import { log } from './verbs/log.ts';
import { make } from './verbs/make.ts';
import { open } from './verbs/open.ts';
import { read } from './verbs/read.ts';
import { remove } from './verbs/remove.ts';
import { report } from './verbs/report.ts';
import { root } from './verbs/root.ts';
import { search } from './verbs/search.ts';
import { seal } from './verbs/seal.ts';
import { snapshot } from './verbs/snapshot.ts';
import { standing } from './verbs/standing.ts';
import { trial } from './verbs/trial.ts';
import { type Machine, NO_WALL } from './wall.ts';
import { STOP_GRACE_MS, type AskOptions, type Place } from '../../src/place/place.store.ts';
import { PLACE_DEADLINE_MS, type PlaceRequests, type PlaceVerb } from '../../src/place/place.ts';

/** Each verb's body, given the folder of Nemia's own that a fetch makes a repository in. */
const VERBS: { readonly [V in PlaceVerb]: (request: PlaceRequests[V], folder: () => string) => Asking<Reply<V>> } = {
  root,
  open,
  follow,
  locate,
  fetch,
  make,
  beside,
  handoff,
  read,
  report,
  changed,
  list,
  search,
  log,
  standing,
  trial,
  inventory,
  remove,
  export: exported,
  seal,
  clone,
  snapshot,
  init,
};

/** `verb`'s body for `request`, which it reads first: one it cannot read is `Malformed` before any command is run. */
function* body<V extends PlaceVerb>(verb: V, request: PlaceRequests[V], { machine, env }: Asked) {
  readable(verb, request);
  return yield* VERBS[verb](request, () => machine.folder(env));
}

/**
 * What `gitPlace` may be given: the environment git runs in, this process's by default; what the machine gives the gits it starts, no wall
 * by default; and what to call for each process it starts.
 */
export type GitPlaceOptions = { readonly env?: NodeJS.ProcessEnv; readonly machine?: Machine; readonly started?: () => void };

/** A git place: one object that answers every repository it is asked of, and keeps nothing of any. */
export function gitPlace(options: GitPlaceOptions = {}) {
  const asked = (verb: PlaceVerb, given: AskOptions | undefined) =>
    ({
      deadlineMs: given?.deadlineMs ?? PLACE_DEADLINE_MS[verb],
      graceMs: given?.graceMs ?? STOP_GRACE_MS,
      env: options.env ?? process.env,
      machine: options.machine ?? NO_WALL,
      started: options.started ?? (() => undefined),
    }) satisfies Asked;
  return {
    declared,
    ask: (verb, request, given) => {
      const by = asked(verb, given);
      return answered(verb, () => body(verb, request, by), by);
    },
    askNow: (verb, request, given) => {
      const by = asked(verb, given);
      return answeredNow(verb, body(verb, request, by), by);
    },
  } satisfies Place as Place;
}
