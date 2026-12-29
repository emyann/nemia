/**
 * The sorts `nemia get cards --sort` takes, and the `orderBy` each asks of the cards' list: apart from the command's words, since the board
 * sorts its Inbox by them and carries no command's words in its first load.
 */
export const INBOX_SORTS = {
  newest: 'metadata.creationTimestamp desc',
  oldest: 'metadata.creationTimestamp',
  name: 'metadata.name',
} as const;
