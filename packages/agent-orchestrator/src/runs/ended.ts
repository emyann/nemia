/**
 * The runs that have ended, by their rows, as SQL: the state of one that failed or was stopped is `waiting`, on the person, so its phase
 * says it. Pure.
 */
export const ENDED = "(runs.state = 'finished' OR runs.phase IN ('failed', 'stopped'))";
