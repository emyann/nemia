/**
 * The package's builtin place, as a layer: `gitPlaceLayer`, the git place (`place/git`) for whoever composes a program — the daemon,
 * the api, `main` where it is handed no place, a test that is about git. The one file of `src` that imports the place's code, and it
 * hands it what the place may not import: the machine's wall, which the runtime renders, and a folder of the store for git's own. Each
 * question is counted in the pass's `place` phase while a pass is metered: its time, and each process the place starts for it
 * (`countSpawn`).
 */
import path from 'node:path';
import { Effect } from 'effect';
import { gitPlace } from '../../place/git/place.ts';
import type { Machine } from '../../place/git/wall.ts';
import { wfRoot } from '../config/config.store.ts';
import { wallHeld, wallNow, writesOnly } from '../runtime-client.ts';
import { PlaceService, type Place } from './place.store.ts';
import { countSpawn, within, withinEffect } from '../meter/tally.store.ts';

/**
 * `place`, each question counted as the pass's `place` phase.
 * @param place The place whose questions are counted.
 */
export const meteredPlace = (place: Place) =>
  ({
    declared: place.declared,
    ask: (verb, request, options) => withinEffect('place', place.ask(verb, request, options)),
    askNow: (verb, request, options) => within('place', () => place.askNow(verb, request, options)),
  }) satisfies Place as Place;

/** This machine as the git place is given it: its wall as the runtime reads and renders it, and `<store>/git`, which no session reaches. */
export const placeMachine: Machine = { wall: wallNow, wallHeld, writesOnly, folder: (env) => path.join(wfRoot(env), 'git') };

/** The git place, metered: one object for every factory and repository of the process it is given to. */
export const builtinGitPlace: Place = meteredPlace(gitPlace({ machine: placeMachine, started: countSpawn }));

/** `builtinGitPlace` as the layer a program is given it by. */
export const gitPlaceLayer = PlaceService.layer(builtinGitPlace);

/**
 * `program` given `builtinGitPlace`, and still to be run: the git place by name, for a caller outside the package that builds no layer
 * of its own. The api's tests call it, and the board's e2e seed does from a string no typecheck reads.
 * @param program The program given the git place.
 */
export const builtin = <A, E, R>(program: Effect.Effect<A, E, R>) => Effect.provide(program, gitPlaceLayer);
