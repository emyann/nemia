/**
 * The two folders a local server's arguments and environment may name, `${WF_STEP_FILES}` and `${WF_WORKSPACE}`, each with an optional
 * `:-default`, and their filling in (`filledIn`): one reading for a step as it is filed and for a person's own session. Pure.
 */

/** The folders a record may name, as `${<name>}` or `${<name>:-<default>}`. */
const RECORD_FOLDERS = ['WF_STEP_FILES', 'WF_WORKSPACE'] as const;

/** Each folder a text names, with its default where it gives one. */
export const RECORD_PLACEHOLDER = /\$\{(WF_STEP_FILES|WF_WORKSPACE)(?::-([^}$]*))?\}/g;

/** The folders of one step or one session, by the names a record says them by. */
export type RecordFolders = Readonly<Record<(typeof RECORD_FOLDERS)[number], string | undefined>>;

/**
 * `text` with each folder it names put in: the one given, else the default the text gives, else nothing.
 * @param text An argument or an environment value of a record.
 * @param folders The folders, by name.
 */
export const filledIn = (text: string, folders: RecordFolders) =>
  text.replace(RECORD_PLACEHOLDER, (_whole, name: keyof RecordFolders, otherwise: string | undefined) => folders[name] ?? otherwise ?? '');
