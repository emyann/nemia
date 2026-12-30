/**
 * How long a Claude Code session the runtime starts is told to keep transcripts. On the sources the runtime gives a session, Claude Code
 * removes the transcripts of its config folder only where a settings file says how long to keep them, and a checkout's own may: so in a
 * folder a caller hands, two clocks would remove the same files (`docs/harness.md`, *When Claude Code removes transcripts*). There it is
 * told to keep them past any use (`KEPT_DAYS`), and `removeRecords` is the one that acts. An organisation's managed settings win over it.
 * A session in the machine user's own folder is told nothing: how long those are kept is theirs to say.
 */
import type { SpawnRequest } from '../seam.ts';
import { isUsersOwn } from '../records.ts';
import { claudeRecords } from './transcript.ts';

/** A hundred years, in days: the setting has no word for never, and its least is 1 (`sdk.d.ts:8527`). */
const KEPT_DAYS = 36_500;

/**
 * The setting that keeps the transcripts of the session `r` starts, to lay over its settings; none where it runs in the machine user's
 * own folder. A task whose settings are a file's path is handed none, since the runtime rewrites no settings file.
 * @param r The spawn, its session's folder and harness folder as they were worked out.
 */
export const keptTranscripts = (r: Pick<SpawnRequest, 'sessionFolder' | 'config'>) => {
  const folder = r.sessionFolder ?? r.config?.harnessFolder;
  return folder === undefined || isUsersOwn(folder, claudeRecords.users()) ? {} : { cleanupPeriodDays: KEPT_DAYS };
};
