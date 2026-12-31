/**
 * What a shared program and the daemon say to each other in the folder its process is handed as `RUNTIME_DIRECTORY`: the factories it is
 * to serve (`factories.json`, which the daemon writes) and those it works for (`serving.json`, which the program writes). Each file is
 * written whole beside itself and renamed into its place, by its one writer. Plain Schemas of JSON.
 */
import { Schema } from 'effect';

/** The factories a shared program is to serve, as `factories.json` says them. */
export const ProgramFactories = Schema.Struct({
  generation: Schema.Finite.annotate({
    description: 'The number of this telling: it goes up exactly when the factories change, and serving.json names the one it answers.',
  }),
  factories: Schema.Array(
    Schema.Struct({
      name: Schema.String.annotate({ description: 'The factory, by its name.' }),
      stateDirectory: Schema.String.annotate({
        description: "The folder the program keeps this factory's files in, which outlives a restart and an upgrade.",
      }),
    }),
  ).annotate({ description: 'Every factory the program serves now. One it serves that is not named here is to be left.' }),
}).annotate({ identifier: 'ProgramFactories', description: 'The factories a shared program is to serve.' });
export type ProgramFactories = typeof ProgramFactories.Type;

/** The factories a shared program works for, as `serving.json` says them. */
export const ProgramServing = Schema.Struct({
  observedGeneration: Schema.Finite.annotate({ description: 'The generation of the factories.json the program last acted on.' }),
  factories: Schema.Array(Schema.String).annotate({
    description:
      'Every factory the program works for, by its name: those it serves, and one it was told to leave until the last of its work there has ended.',
  }),
}).annotate({ identifier: 'ProgramServing', description: 'The factories a shared program works for.' });
export type ProgramServing = typeof ProgramServing.Type;
