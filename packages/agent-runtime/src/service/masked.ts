/**
 * What the engine serves of a session that only its harness wrote, its transcript and the text it is writing, with the values its task's
 * secrets have now masked (`harness/secret-mask.ts`). The harness's own file is never written: it resumes the session from it. A value
 * replaced or removed since is no longer known, so what the harness wrote of it is served as it stands.
 */
import { Stream } from 'effect';
import type { State } from '../core/index.ts';
import type { Followed, TranscriptEvent } from '../harness/seam.ts';
import { secretValuesNow, type Secrets } from '../harness/secret-env.ts';
import { maskedJson, maskedText, masksOf, textMask, type Masks } from '../harness/secret-mask.ts';

/**
 * What is masked in what is served of the session of the task `state` is of: the values its secrets have now.
 * @param secrets What the engine gives, or none.
 * @param taskId The task's id.
 * @param state The task's state, whose config names its secrets.
 */
export const masksNow = (secrets: Secrets | undefined, taskId: string, state: Pick<State, 'config'>) =>
  masksOf(secretValuesNow(secrets, state.config, taskId));

/**
 * The events of a transcript, masked in what each says: its text, its tool's input and its result.
 * @param masks What is masked (`masksNow`).
 * @param events The events, as the harness's reader gave them.
 */
export const maskedEvents = (masks: Masks, events: TranscriptEvent[]) =>
  masks.length === 0
    ? events
    : events.map(({ text, tool, result, ...event }) => ({
        ...event,
        ...(text === undefined ? {} : { text: maskedText(masks, text) }),
        ...(tool === undefined ? {} : { tool: { ...tool, input: maskedJson(masks, tool.input) } }),
        ...(result === undefined ? {} : { result: { ...result, text: maskedText(masks, result.text) } }),
      }));

/**
 * What masks each moment of a session followed: its events, and each block of text over its pieces, begun anew where a piece is the whole
 * text so far. The values are asked at each state it says, the first moment being one, since a session taken up again is given new ones.
 */
const momentMask = (masksAsked: () => Masks) => {
  let masks: Masks = [];
  const blocks = new Map<string, ReturnType<typeof textMask>>();
  return (moment: Followed) => {
    if (moment.kind === 'state') {
      masks = masksAsked();
      return moment;
    }
    if (moment.kind === 'events') return { ...moment, events: maskedEvents(masks, moment.events) };
    const { key, text, append, last } = moment;
    const mask = (append ? blocks.get(key) : undefined) ?? textMask(masks);
    if (last) blocks.delete(key);
    else blocks.set(key, mask);
    return { ...moment, text: mask.write(text) + (last ? mask.end() : '') } satisfies Followed;
  };
};

/**
 * A session followed live, each moment masked. The end of a piece that may begin a value comes with the next piece.
 * @param moments The session's moments, as its harness's runner gives them.
 * @param masksAsked Asks what is masked now (`masksNow`).
 */
export const maskedMoments = <E, R>(moments: Stream.Stream<Followed, E, R>, masksAsked: () => Masks) =>
  Stream.suspend(() => Stream.map(moments, momentMask(masksAsked)));
