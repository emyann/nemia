/**
 * Whether the board follows the workflow feed: `connecting` until its stream first opens, `open` while it does, `down` while it cannot —
 * dropped and being resumed, refused, or unreadable on the api's side. What the root's header says as `data-feed`.
 */
export type FeedStatus = 'connecting' | 'open' | 'down';
