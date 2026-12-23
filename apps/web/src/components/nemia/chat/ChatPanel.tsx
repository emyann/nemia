/**
 * Nemia's chat, as the canvas draws it: her header, the band that says why she stopped or that the board lost the daemon, her talk, the
 * messages this browser kept, and the composer. A kept message the api refused raises no band: its own line under it says what the api
 * said. In her side sheet beside the page (`HerSheet`), with no frame of its own, the sheet being its frame; or the page of its own at
 * `/chat`, the same panel full-bleed in the look's cut frame — alive while her session is up, a quiet outline while she is down. Either
 * way it takes the whole of the room it is given, so its header and its controls, and its composer, are all inside the window. What may
 * be long — her talk, her greeting — scrolls inside the panel; the kept message, its band and the composer keep their room.
 *
 * A chat the board cannot read at all says so, and draws no greeting: a level, a count of factories and runs at work read from nothing
 * would be facts the board does not have. A chat the api cannot stream and is reading again on a beat says so quietly, apart from that
 * failure, and draws no greeting either, for the same reason (`ChatRetryingBand`). Before the first read is in it draws the talk's shape
 * (`TalkReading`), and neither her header nor the composer says where she is; words sent meanwhile stand in her talk at once.
 *
 * Her talk, her empty shell and her composer are the family's (`components/conversation/`), under the `chat` prefix every page of hers
 * reads; the panel is where her presence becomes the composer's words (`composerWords`), its label and its button (`composerButton`),
 * so no part of the family knows her vocabulary.
 *
 * While exactly one question of hers waits on the person, drawn as the form (`askInWords`), the composer invites their own words and
 * what they write answers that question (`wordsAnswer`) rather than being said to her as the next message; for a proposal, for
 * several questions and for none, it sends as it always does.
 *
 * Words a page asked her with (`chat.draft`) wait in the composer, focused, and are sent as a message even while a question of hers
 * waits on words: they are never filed as an answer to her.
 *
 * Escape closes it in her sheet, as the frame's own bar closes on Escape; the page closes on nothing, being a page.
 */
import { useEffect } from 'react';
import { Refusal } from '@/components/gate/Ask';
import { CutFrame } from '@/components/look';
import { askInWords, wordsAnswer } from '@/lib/chatFollowing';
import { composerButton, composerWords } from '@/lib/nemia';
import type { NemiaStatus } from '@/lib/api/nemia';
import type { Presence } from '@/lib/presence';
import type { NemiaChat } from '@/lib/useNemiaChat';
import { cn } from '@/lib/utils';
import { Composer } from '@/components/conversation/Composer';
import { TalkEmpty } from '@/components/conversation/Talk';
import { TalkReading } from '@/components/conversation/TalkReading';
import { ChatCannotStartBand, ChatLostBand, ChatRetryingBand, ChatUnreadableBand } from './ChatBand';
import { ChatEmpty } from './ChatEmpty';
import { ChatHeader, type ChatMode } from './ChatHeader';
import { ChatKeptMessage } from './ChatKept';
import { ChatTalk } from './ChatTalk';

/** How far the panel's two corners are cut, in pixels: the look's card cut, nearest the canvas's 22. */
const PANEL_CUT = 24;

type Props = {
  chat: NemiaChat;
  nemia: NemiaStatus | undefined;
  presence: Presence;
  atWork: number;
  now: Date;
  mode: ChatMode;
  onClose: () => void;
};

/**
 * The words the person typed to a question of hers that the api refused, to put back in the composer, and the key that draws the
 * composer afresh once for each try, so a second refusal puts them back again.
 * @param answers What the person has filed to her asks, by call.
 * @param inWords The ask the composer's words answer, if there is one.
 */
const putBack = (answers: NemiaChat['answers'], inWords: ReturnType<typeof askInWords>) => {
  const said = inWords === undefined ? undefined : answers.get(inWords.call);
  return said?.write.kind === 'refused'
    ? { words: said.picks[0]?.words, key: `refused-${said.tries}` }
    : { words: undefined, key: 'composer' };
};

/**
 * How the composer starts: on the words a page asked her with, focused and drawn afresh for each ask, else on what the api refused.
 * @param draft The words a page asked her with, if any wait.
 * @param back What the composer starts on and the key that draws it afresh, where an answer was refused and no page asked her.
 */
const startOf = (draft: NemiaChat['draft'], back: ReturnType<typeof putBack>) =>
  draft === null ? { key: back.key, start: back.words } : { key: `draft-${draft.id}`, start: draft.words, focus: true };

/**
 * What the composer's send does: the words a page asked her with are said to her as a message even while a question waits on words;
 * else they answer that question, and where none waits they are said to her.
 * @param chat Her chat, whose `draft` says whether a page asked her.
 * @param inWords The ask the composer's words answer, if there is one.
 */
const sendOf = (chat: NemiaChat, inWords: ReturnType<typeof askInWords>) => (text: string) =>
  inWords === undefined || chat.draft !== null ? chat.send(text) : chat.answer(inWords.call, wordsAnswer(inWords, text));

/**
 * The composer's stop: its label, its press, and pending while its write is out.
 * @param chat Her chat, whose `stopping` says where the write stands.
 */
const stopOf = (chat: NemiaChat) => ({ label: 'Stop her answer', press: chat.stop, pending: chat.stopping?.kind === 'out' });

/** The api's refusal of the stop, under the composer. */
function StopRefusal({ write }: { write: NemiaChat['stopping'] }) {
  return write?.kind === 'refused' ? <Refusal error={write.error} not="Not stopped" /> : null;
}

/**
 * The oldest of the kept messages the board lost, which it is trying again; none where the api refused each.
 * @param kept The messages that did not go, oldest first.
 */
const lostOf = (kept: NemiaChat['kept']) => kept.find((one) => one.refused === undefined);

/**
 * The messages this browser kept, oldest first, and the band that says the daemon does not answer while one of them is lost. One keeps
 * its room; several take half the panel at most and scroll in it, so the band and the composer stay in the window.
 */
function Unsent({ chat, now }: { chat: NemiaChat; now: Date }) {
  const lost = lostOf(chat.kept);
  return (
    <>
      <div className={cn('flex shrink-0 flex-col gap-3.5', chat.kept.length > 1 && 'max-h-1/2 overflow-y-auto')}>
        {chat.kept.map((one) => (
          <ChatKeptMessage
            key={one.at}
            kept={one}
            sending={chat.resending.has(one.at)}
            onAgain={() => chat.sendKept(one)}
            onEdit={(text) => chat.editKept(one, text)}
            onDiscard={() => chat.discardKept(one)}
          />
        ))}
      </div>
      {lost !== undefined && (
        <div className="shrink-0">
          <ChatLostBand since={lost.at} now={now} />
        </div>
      )}
    </>
  );
}

/** The panel: everything the canvas's states draw, each part deciding for itself whether it is drawn. */
export function ChatPanel({ chat, nemia, presence, atWork, now, mode, onClose }: Props) {
  const { state, kept } = chat;
  const unreadable = state.error !== null;
  const retrying = state.retrying;
  const inWords = askInWords(state.events);
  const back = putBack(chat.answers, inWords);

  useEffect(() => {
    if (mode === 'page') return;
    const onKey = (event: globalThis.KeyboardEvent) => {
      if (event.key === 'Escape' && !event.defaultPrevented && !event.isComposing) onClose();
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [mode, onClose]);

  const panel = (
    <section
      aria-label="Nemia's chat"
      data-chat-panel={mode}
      className={cn('flex h-full min-w-0 min-h-0 flex-col gap-3.5', mode === 'page' && 'px-4.5 pt-4 pb-4.5')}
    >
      <ChatHeader nemia={nemia} presence={presence} reading={state.loading} mode={mode} onClose={onClose} />
      <hr className="shrink-0 border-outline-variant" />
      {presence.down && presence.cannotStart !== null && !unreadable && <ChatCannotStartBand words={presence.cannotStart} />}
      {retrying !== null && <ChatRetryingBand why={retrying} />}
      {unreadable && <ChatUnreadableBand why={state.error ?? ''} />}
      {state.events.length > 0 || chat.sending.length > 0 ? (
        <ChatTalk
          events={state.events}
          sending={chat.sending}
          presence={state.presence}
          onRead={chat.markRead}
          answers={chat.answers}
          onAnswer={chat.answer}
        />
      ) : state.loading ? (
        <TalkReading marks="chat" label="Reading chat…" />
      ) : (
        !unreadable &&
        retrying === null && (
          <TalkEmpty marks="chat">
            <ChatEmpty nemia={nemia} presence={presence} atWork={atWork} onSend={chat.send} />
          </TalkEmpty>
        )
      )}
      {kept.length > 0 && <Unsent chat={chat} now={now} />}
      <div className="shrink-0">
        <Composer
          {...startOf(chat.draft, back)}
          marks="chat"
          label="Message to Nemia"
          placeholder={composerWords(presence, inWords !== undefined, kept.length > 0 && lostOf(kept) === undefined, state.loading)}
          off={presence.notSent}
          sendLabel="Send"
          onSend={sendOf(chat, inWords)}
          {...(composerButton(presence) === 'stop' ? { stop: stopOf(chat) } : {})}
        />
        {composerButton(presence) === 'stop' && <StopRefusal write={chat.stopping} />}
      </div>
    </section>
  );
  if (mode === 'sheet') return panel;
  return (
    <CutFrame hue={presence.down ? 'none' : 'alive'} size={PANEL_CUT} fill className="flex h-full w-full min-w-0 min-h-0 flex-col">
      {panel}
    </CutFrame>
  );
}
