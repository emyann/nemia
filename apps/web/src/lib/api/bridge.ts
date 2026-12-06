/** Where a session is reached on the web, as `objects` says it beside Nemia's status (`NemiaStatus.bridge`). */
import type { NemiaStatus } from './nemia.ts';

/** A session's web link, or why it has none. */
export type Bridge = NonNullable<NemiaStatus['bridge']>;
