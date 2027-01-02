/** What takes a database back to before `0038_daemon_state` (`src/keyspace/daemon-state.store.ts`): none of the tables it adds. */
export const NO_DAEMON_STATE =
  'DROP TABLE standing_places; DROP TABLE standing_read; DROP TABLE passes; DROP TABLE schedule_tries; DROP TABLE program_tasks;';
