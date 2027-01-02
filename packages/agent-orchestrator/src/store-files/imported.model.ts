/** The mark of the old files the upgrade left where they are (`STATE_LEFT`), as it is kept among the `conversions`. Pure. */
import { Schema } from 'effect';

/** What the mark holds: each old file the upgrade left where it is, by its path from the store's root, and why. */
export const StateFilesLeft = Schema.fromJsonString(Schema.Array(Schema.Struct({ at: Schema.String, why: Schema.String })));

/** An old file the upgrade left where it is, by its path from the store's root, and why. */
export type StateFileLeft = (typeof StateFilesLeft.Type)[number];
