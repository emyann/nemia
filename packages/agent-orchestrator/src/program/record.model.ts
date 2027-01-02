/** A task the programs' controller keeps, as its row of `program_tasks` holds it (`KeptProgram`). Pure. */
import { Schema } from 'effect';

/**
 * A task the controller keeps: its id, its program's name, whether factories share it, the number of its last telling, the factories it
 * serves, and those it was told to leave and may still work for. A task that is not shared has one factory, served or left.
 */
export const KeptProgramSchema = Schema.Struct({
  id: Schema.String,
  program: Schema.String,
  shared: Schema.Boolean,
  generation: Schema.Finite,
  factories: Schema.Array(Schema.String),
  leaving: Schema.Array(Schema.String),
});
export type KeptProgram = typeof KeptProgramSchema.Type;
