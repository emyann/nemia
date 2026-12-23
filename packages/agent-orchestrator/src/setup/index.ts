/**
 * A run's setup: what must be ready before a step of it is filed. The judgement and the served list are `setup.ts`'s, and what the pass and
 * the verbs do for it `setup.verb.ts`'s, which a verb imports from there.
 */
export { heldBySetup, SETUP_WAIT, setupOf, setupWake } from './setup.ts';
