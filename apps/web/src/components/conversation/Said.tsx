/**
 * One thing said in a conversation of the board, drawn by who said it: the agent's words in a cut bubble, with the pages they name as
 * the look's filled buttons under it; the person's own in a ringed bubble at the right; another agent's in a ringed bubble at the left,
 * under its own name, apart from both (`Peer`); and a quiet line through the look's `Marker`
 * for what frames a conversation rather than being said in it (`Note`). Who said it and when stands over each bubble (`Who`), which a
 * conversation's own parts take for a bubble of their own.
 *
 * The message a conversation is being told as it is written is the agent's bubble alone (`Writing`), with no `Who` over it: who is
 * saying it and when are the whole message's, which takes its place the moment it is read.
 *
 * Every data mark is written under the prefix `marks` names (`mark`), so each conversation keeps the names its own pages read.
 */
import type { ReactNode } from 'react';
import { CutBubble, CutButton, Marker } from '@/components/look';
import { Pending } from 'ui/parts';
import { Body } from 'ui/ds';
import { mark, type ConversationItem } from '@/lib/conversation';
import { routeOfHref } from '@/lib/routeHref';
import { timeOfDay } from 'ui/facts/timeOfDay';
import { Markdown } from 'ui/parts';

/** What was said, as the family's `said` item holds it. */
type Spoken = Extract<ConversationItem, { kind: 'said' }>;

/** Who said it, over the words: `Nemia · 5:40 PM`, `You · 5:52 PM`. */
export function Who({ who, at, children }: { who: string; at: string; children?: ReactNode }) {
  return (
    <div className="flex items-center gap-2">
      <span className="text-label-small text-on-surface-variant uppercase">{`${who} · ${timeOfDay(new Date(at))}`}</span>
      {children}
    </div>
  );
}

/** A quiet line in a conversation: what frames it rather than being said in it. `what` says which, under the caller's prefix. */
export function Note({ what, marks, children }: { what: string; marks: string; children: ReactNode }) {
  return (
    <Marker {...mark(marks, 'marker', what)} className="text-body-small">
      {children}
    </Marker>
  );
}

/**
 * The agent's words: the sentence as it stands, markdown and all, and each page it named as the look's quiet cut button under it,
 * since it repeats down the conversation, its address cut into the path, search and hash the router's link takes (`routeOfHref`), so
 * its preload reads the page the address names.
 */
function Theirs({ said, marks }: { said: Spoken; marks: string }) {
  return (
    <div {...mark(marks, 'message', 'agent')} className="flex max-w-[94%] flex-col gap-1.5">
      <Who who={said.who} at={said.at} />
      <CutBubble {...mark(marks, 'bubble', 'agent')}>{said.markdown ? <Markdown>{said.text}</Markdown> : said.text}</CutBubble>
      {said.links.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {said.links.map((link) => (
            <CutButton key={`${link.href} ${link.words}`} {...routeOfHref(link.href)} quiet>
              {link.words}
            </CutButton>
          ))}
        </div>
      )}
    </div>
  );
}

/** The message being written, as it comes: the agent's bubble, its words as they stand, and nothing said over it yet. */
export function Writing({ text, marks }: { text: string; marks: string }) {
  return (
    <div {...mark(marks, 'message', 'writing')} className="flex max-w-[94%] flex-col gap-1.5">
      <CutBubble pre {...mark(marks, 'bubble', 'writing')}>
        {text}
      </CutBubble>
    </div>
  );
}

/**
 * The person's own words, at the right, in a ringed bubble: only what they wrote is drawn as theirs. While they are being sent, the
 * wait's glyph and its word stand beside who said them.
 */
function Yours({ said, marks }: { said: Spoken; marks: string }) {
  return (
    <div {...mark(marks, 'message', 'person')} className="flex max-w-[94%] flex-col items-end gap-1.5 self-end">
      <Who who={said.who} at={said.at}>
        {said.sending && (
          <span {...mark(marks, 'sending')} className="inline-flex items-center gap-1.5 text-on-surface-variant">
            <Pending size={14} />
            <Body size="small" component="span">
              Sending…
            </Body>
          </span>
        )}
      </Who>
      <div
        {...mark(marks, 'bubble', 'person')}
        className="px-3.5 py-2.5 text-body-medium text-on-surface ring-1 ring-outline-variant ring-inset"
      >
        {said.markdown ? <Markdown>{said.text}</Markdown> : said.text}
      </div>
    </div>
  );
}

/**
 * Another agent's words to the session, at the left in a ringed bubble rather than the session's own agent's filled one, as they stand,
 * under the name it speaks under and the word `agent`: never drawn as the person's, nor as the session's own agent's.
 */
function Peer({ said, marks }: { said: Spoken; marks: string }) {
  return (
    <div {...mark(marks, 'message', 'peer')} className="flex max-w-[94%] flex-col gap-1.5">
      <Who who={`${said.who} · agent`} at={said.at} />
      <div
        {...mark(marks, 'bubble', 'peer')}
        className="px-3.5 py-2.5 whitespace-pre-wrap text-body-medium text-on-surface ring-1 ring-outline ring-inset"
      >
        {said.text}
      </div>
    </div>
  );
}

/** One thing said, drawn as theirs at the right, as another agent's at the left in a ring, or as the agent's at the left. */
export function Said({ said, marks }: { said: Spoken; marks: string }) {
  if (said.yours) return <Yours said={said} marks={marks} />;
  return said.by === 'peer' ? <Peer said={said} marks={marks} /> : <Theirs said={said} marks={marks} />;
}
