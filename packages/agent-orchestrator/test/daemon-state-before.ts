/** What takes a database back to before `0039_chat` (`src/keyspace/chat-tables.store.ts`): none of the tables it adds. */
export const NO_CHAT = 'DROP TABLE chat_lines; DROP TABLE chat_reads;';

/** What takes a database back to before `0038_daemon_state` (`src/keyspace/daemon-state.store.ts`): none of the tables added since. */
export const NO_DAEMON_STATE = `${NO_CHAT} DROP TABLE standing_places; DROP TABLE standing_read; DROP TABLE passes; DROP TABLE schedule_tries; DROP TABLE program_tasks;`;
