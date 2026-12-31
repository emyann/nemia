/**
 * How long what a finished run leaves is kept: which count of days holds for a factory (`daysKept`), until when what is announced still
 * stands (`noticeUntil`), and when a folder goes (`folderGoes`), each proved by `contracts/folder-retention.contract.ts`; the clocks there
 * are, how a person types one, and what is read of a word that is one. Pure.
 */
import type { DaysKeptOf, FolderGoesOf, NoticeUntil } from '../../contracts/folder-retention.contract.ts';

/**
 * The days something is kept after its run's last activity, and who set them: the factory's own where it has one, else the server's. Pure.
 * @param server The server's days.
 * @param own The factory's own, or null where it set none.
 */
export const daysKept: DaysKeptOf = (server, own) => (own === null ? { days: server, by: 'server' } : { days: own, by: 'factory' });

/**
 * When a folder goes, and whether that is to be announced now. Pure.
 * @param facts When its clock says it goes, the moment before which nothing of its run goes, and the time now.
 */
export const folderGoes: FolderGoesOf = ({ clockAt, notBefore, now }) => {
  if (notBefore === null) return { at: clockAt, announce: false };
  return { at: clockAt >= notBefore ? clockAt : notBefore, announce: clockAt <= now && now < notBefore };
};

/**
 * Until when a folder stands once its going is announced, or null for a run given no notice. Pure.
 * @param facts The date the run was given, when its folder was announced, its clock, the time now and how long a notice is.
 */
export const noticeUntil: NoticeUntil = ({ notBefore, saidAt, clockAt, now, noticeMs }) => {
  if (notBefore === null) return null;
  const given = saidAt === null ? (now > clockAt ? now : clockAt) : saidAt;
  return given + noticeMs > notBefore ? given + noticeMs : notBefore;
};
