/**
 * Nemia's chat as the panel holds it, and everything about it that is pure, so a node test proves it without a browser: the followed
 * state (`ChatFollowed`), the merge of the stream's events by their id (`mergeChatEvents`), what each of its frames does
 * (`changedChat`, `followChat`), the one translation of the api's presence into the board's (`presenceOf`), her
 * consecutive calls folded into a turn (`foldChat`) and that fold mapped onto the one shape both conversations draw (`chatItems`, her
 * adapter onto `lib/conversation.ts`, a step's session having one of its own), the links read out of her words (`linksOf`) and the
 * steps of runs and the proposals they bring (`broughtOf`, `lib/stepLink.ts`; `proposalLinkOf`, `lib/proposalLink.ts`), how an ask of
 * hers is drawn (`drawnAsk`) and what is left to answer of one of several questions (`askLeft`, `askAnswered`), where an ask stands
 * (`askState`, `asksOpen`), which of them the composer's own words answer (`askInWords`,
 * `wordsAnswer`), what is under way at the talk's foot (`herWait`), and which of her messages are new to the person (`newFrom`,
 * `readableFrom`).
 *
 * Beside the effect in `lib/useNemiaChat.ts`, as `lib/following.ts` sits beside `lib/useStepTranscript.ts`. The transport under
 * `followChat` is the one follower both conversations run on, `lib/follow.ts`.
 */
import type { AskStateOf } from '../../contracts/ask-state.contract.ts';
import type { HerWaitOf } from '../../contracts/her-wait.contract.ts';
import type { AskPick, AskQuestion, ChatEvent, ChatPresence } from './api/chat.ts';
import { CHAT_STREAM_SCHEMAS } from './api/chat.ts';
import { UnreadAnswer } from './api/read.ts';
import { streamDataOf } from './api/stream.ts';
import type { ConversationItem } from './conversation.ts';
import { follow, type Followed, type Follower, type Frames, type StreamLike } from './follow.ts';
import { proposalLinkOf } from './proposalLink.ts';
import { broughtOf } from './stepLink.ts';

export { broughtOf } from './stepLink.ts';

/** One tool call of hers, as her chat gives it. */
export type ChatCall = Extract<ChatEvent, { kind: 'call' }>;

/** Her message, the person's, another agent's, or the keeper's marker. */
export type ChatMessage = Extract<ChatEvent, { kind: 'message' }>;

/**
 * A question of hers, a proposal, or a permission — a call of hers that would prompt: a call of hers waiting on the person, until they
 * answer it.
 */
export type ChatAsk = Extract<ChatEvent, { kind: 'question' | 'proposal' | 'permission' }>;

/** Whether an event of her chat is an ask of hers. */
const isAsk = (event: ChatEvent): event is ChatAsk => event.kind === 'question' || event.kind === 'proposal' || event.kind === 'permission';

/**
 * How the ask `questions` is drawn, the canvas's three boards: `many` for several questions (board 7b, a tab for each and a recap);
 * `actions` for one question whose every choice carries no explanation, which the proposal's buttons say whole (boards 5 and 6); and
 * `form` for one question whose choices explain themselves, which the radio form draws (board 7). Pure, and the same rule the package
 * reads to say whether an ask is a proposal.
 * @param questions The ask's questions, each with its choices.
 */
export const drawnAsk = (questions: readonly AskQuestion[]) =>
  questions.length > 1 ? 'many' : (questions[0]?.options ?? []).every((option) => option.description.trim() === '') ? 'actions' : 'form';

/**
 * Whether the question `question` is answered by `pick`: a label chosen, or words of their own with something in them.
 * @param pick What the person picked for the question, or undefined where they picked nothing.
 */
export const askAnswered = (pick: AskPick | undefined) =>
  pick === undefined ? false : pick.words === undefined ? (pick.labels ?? []).length > 0 : pick.words.trim() !== '';

/**
 * What the recap says of how many are left: `2 not answered` while any is, `All answered` once none is.
 * @param open How many questions are not answered.
 */
export const askLeft = (open: number) => (open > 0 ? `${open} not answered` : 'All answered');

/**
 * Where an ask stands, the one reading her presence, the composer's words and the drawing of the ask all take (proved by
 * `contracts/ask-state.contract.ts`): answered once the person chose, cut when its call stopped waiting with nothing chosen,
 * open otherwise.
 * @param ask What the ask carries of where it stands: its `chose` and its `cutAt`.
 */
export const askState: AskStateOf = (ask) => (ask.chose !== undefined ? 'answered' : ask.cutAt !== undefined ? 'cut' : 'open');

/**
 * The asks of `events` that wait on the person: what the composer's words and the panel's cue are about. One the person answered
 * waits on nobody, and neither does one whose call was cut: she has been told as much, and the board asks for nothing it is not
 * holding a call open for (`askState`).
 * @param events Her chat's events, oldest first.
 */
export const asksOpen = (events: readonly ChatEvent[]) =>
  events.filter((event): event is ChatAsk => isAsk(event) && askState(event) === 'open');

/**
 * The ask of hers the composer's own words answer, where there is one: exactly one ask waits on the person and it is drawn as the form
 * (board 7), one question whose choices explain themselves. A proposal's choices are said whole by its own buttons and take no words
 * of the person's, and several questions are answered in their own flow, each with a row for their words; so for either, and for two
 * asks at once — where the words would name no question — the composer is what it always is, and this is `undefined`. Pure.
 * @param events Her chat's events, oldest first.
 */
export const askInWords = (events: readonly ChatEvent[]) => {
  const open = asksOpen(events);
  const one = open.length === 1 ? open[0] : undefined;
  return one !== undefined && drawnAsk(one.questions) === 'form' ? one : undefined;
};

/**
 * The person's own words from the composer as the answer to the one question `ask` waits on: the pick its held call takes. Pure.
 * @param ask The ask the words answer.
 * @param text The person's words, as typed in the composer.
 */
export const wordsAnswer = (ask: ChatAsk, text: string) => [{ question: ask.questions[0]?.question ?? '', words: text }];

/** Where she is before a read answers: down, since nothing says she is up. */
export const CHAT_DOWN: ChatPresence = { up: false, answering: false, waitsOnYou: 0, unread: 0, wakes: false, whyNot: null };

/**
 * Her chat as the panel holds it: the events it knows, oldest first; where she is, as the api last said; the `cursor` a stream resumes
 * from, null before the first read; whether the stream is still open (`live`); whether the first read is in flight (`loading`); why the
 * chat could not be read at all, if it could not; and why the api is reading it again, if it is (`retrying`).
 */
export type ChatFollowed = Followed & {
  events: ChatEvent[];
  presence: ChatPresence;
  cursor: string | null;
  loading: boolean;
};

/**
 * What the panel holds before its first read: nothing, being read when there is one (`loading`).
 * @param loading Whether the first read is in flight.
 */
export const unreadChat = (loading: boolean) => ({
  events: [],
  presence: CHAT_DOWN,
  cursor: null,
  live: false,
  loading,
  error: null,
  retrying: null,
});

/**
 * `known` with `incoming` merged in: an event whose `id` is already known is replaced where it stands, and one that is not is appended.
 * By the id alone, unlike a step's transcript, which pairs a result with its call and so keys on the kind beside it: her chat gives an
 * event one id for its life, and a call whose state moved from running to done is that same call, drawn once.
 * @param known The events the panel knows, oldest first.
 * @param incoming The events a frame brings, in the order they came.
 */
export function mergeChatEvents(known: readonly ChatEvent[], incoming: readonly ChatEvent[]) {
  const merged = [...known];
  if (!incoming.length) return merged;
  const where = new Map(merged.map((event, i) => [event.id, i]));
  for (const event of incoming) {
    const i = where.get(event.id);
    if (i === undefined) {
      where.set(event.id, merged.length);
      merged.push(event);
    } else {
      merged[i] = event;
    }
  }
  return merged;
}

/** What one frame of her chat's stream does to what the panel holds: events, where she is, or a read that failed. */
type ChatChange =
  | { kind: 'events'; events: ChatEvent[] }
  | { kind: 'presence'; presence: ChatPresence }
  | { kind: 'cursor'; cursor: string };

/**
 * `s` after the change `c`: events merged in by their id, the presence replaced whole, the cursor moved.
 * @param s Her chat as the panel holds it.
 * @param c The change one frame of the stream brings.
 */
export function changedChat(s: ChatFollowed, c: ChatChange) {
  if (c.kind === 'events') return { ...s, events: mergeChatEvents(s.events, c.events) };
  if (c.kind === 'presence') return { ...s, presence: c.presence };
  return { ...s, cursor: c.cursor };
}

/**
 * `s` with the person's message `taken` among its events, as the send's own answer says it. Where her stream brought the message first,
 * its event stands: it may already say when she was handed it, which the answer cannot.
 * @param s Her chat as the panel holds it.
 * @param taken The message as the api's answer to its send gives it.
 */
export const takenChat = (s: ChatFollowed, taken: ChatEvent) =>
  s.events.some((event) => event.id === taken.id) ? s : changedChat(s, { kind: 'events', events: [taken] });

/** The arrivals one of her stream's events brings: what it decoded, or its decode's `UnreadAnswer`, and the cursor its id is, if any. */
const brought = (event: ChatChange | UnreadAnswer, id: string) => [event, ...(id ? [{ kind: 'cursor' as const, cursor: id }] : [])];

/**
 * What her chat's stream means, for `follow`: `presence` replaces where she is, `chat` merges one event by its id, and either moves the
 * cursor to the id it came with; each event's data is decoded by its schema (`streamDataOf`), and one that does not decode is handed to
 * `follow` to say as it is (an `UnreadAnswer`), its cursor moved all the same, while the stream goes on.
 * Her chat has no event that ends it: the api follows it for as long as the panel is open.
 */
const chatFollower: Follower<ChatFollowed, ChatChange> = {
  reads: {
    presence: (m) => {
      const presence = streamDataOf(CHAT_STREAM_SCHEMAS, 'presence', m.data);
      return brought(presence instanceof UnreadAnswer ? presence : { kind: 'presence', presence }, m.lastEventId);
    },
    chat: (m) => {
      const event = streamDataOf(CHAT_STREAM_SCHEMAS, 'chat', m.data);
      return brought(event instanceof UnreadAnswer ? event : { kind: 'events', events: [event] }, m.lastEventId);
    },
  },
  over: [],
  fold: changedChat,
  joined: (last, next) => {
    if (last.kind !== 'events' || next.kind !== 'events') return false;
    last.events.push(...next.events);
    return true;
  },
  ending: (s) => s,
  opened: (s) => (s.live ? s : { ...s, live: true }),
  unreadable: (m) => {
    const said = streamDataOf(CHAT_STREAM_SCHEMAS, 'unreadable', m.data);
    return said instanceof UnreadAnswer ? null : said;
  },
  words: {
    unread: 'Her chat could not be read.',
    refused: 'Chat stream refused. Reload the page.',
  },
};

/**
 * Her chat followed on `stream`, each change written through `update` (`follow`, `chatFollower`), apart from React so a node test
 * proves it without a browser: `useNemiaChat` opens the stream and hands it here. Returns what stops following.
 * @param stream Her chat's stream, opened.
 * @param update Writes a change to what the panel holds.
 * @param frames How the events that arrive together are merged once: the browser's animation frames, or a test's own.
 */
export const followChat = (stream: StreamLike, update: (change: (s: ChatFollowed) => ChatFollowed) => void, frames: Frames) =>
  follow(stream, chatFollower, update, frames);

/**
 * Where she is as her face and its cues read it (`lib/presence.ts`), the one writer of it: the api's presence `api`, whether this
 * browser keeps a message the api would not take (`notSent`), the runs that wait on the person as the run list counts them
 * (`runsWaiting`, its `counts.waiting`, the number the Runs page and the rail say: `frameRunsQuery`), and her asks the person has not
 * answered among `events` (`asksOpen`). The api's own `waitsOnYou` adds those two into one number of its own, from a reading of the runs
 * that is not the run list's, so neither part is read from it. Where her session is not up she reads as resting where a message starts
 * it (`wakes`), and as down only where none can: no binding says either, since a message starts her bound or not.
 * @param api Where she is, as the api last said.
 * @param notSent Whether this browser keeps a message the api would not take.
 * @param runsWaiting How many runs wait on the person, as the run list counts them.
 * @param events Her chat's events, oldest first.
 */
export const presenceOf = (api: ChatPresence, notSent: boolean, runsWaiting: number, events: readonly ChatEvent[]) => ({
  runsWaiting,
  asksWaiting: asksOpen(events).length,
  notSent,
  down: !api.up && !api.wakes,
  resting: !api.up && api.wakes,
  cannotStart: api.whyNot,
  answering: api.answering,
  unread: api.unread,
});

/** A block of her talk: one event drawn as itself, or her consecutive calls folded into one turn. */
export type ChatItem = { kind: 'event'; event: ChatEvent } | ChatTurn;

/**
 * Her calls between two of anything else, as one turn: its `id` the first call's, its calls in the order they came, `running` while
 * one of them is at work or waits on the person, and `ms` from the first call to the last.
 */
type ChatTurn = { kind: 'turn'; id: string; calls: ChatCall[]; running: boolean; ms: number };

/** The milliseconds from the first of `calls` to the last, 0 where either moment does not parse. */
const spanOf = (calls: readonly ChatCall[]) => {
  const ms = Date.parse(calls[calls.length - 1].at) - Date.parse(calls[0].at);
  return Number.isFinite(ms) && ms > 0 ? ms : 0;
};

/** The calls gathered so far as a turn. */
const turnOf = (calls: ChatCall[]) =>
  ({
    kind: 'turn',
    id: calls[0].id,
    calls,
    running: calls.some((call) => call.state === 'running' || call.state === 'waits'),
    ms: spanOf(calls),
  }) satisfies ChatTurn;

/**
 * Her chat drawn as blocks, in the order it came: each run of consecutive calls folded into one turn (`turnOf`), everything else as
 * itself. A turn still running is drawn open, with its last call alive; a finished one folds into its one line (`turnWords`).
 * @param events Her chat's events, oldest first.
 */
export function foldChat(events: readonly ChatEvent[]) {
  const out: ChatItem[] = [];
  let calls: ChatCall[] = [];
  const close = () => {
    if (calls.length) out.push(turnOf(calls));
    calls = [];
  };
  for (const event of events) {
    if (event.kind === 'call') calls.push(event);
    else {
      close();
      out.push({ kind: 'event', event });
    }
  }
  close();
  return out;
}

/**
 * How a message is drawn, by who it is from: the keeper's words as one quiet marker line, since the keeper frames what the person wrote
 * and writes nothing of its own; the person's own words as their bubble; another agent's as that agent's (`peer`), never the person's;
 * hers as hers. Only an outbox entry the person wrote is drawn as the person's.
 * @param message The message, who it is from read.
 */
export const drawnAs = (message: ChatMessage) =>
  message.from === 'keeper' ? 'marker' : message.from === 'person' ? 'person' : message.from === 'peer' ? 'peer' : 'agent';

/** Whether an event is a message of hers, which is what goes unread. */
const hers = (event: ChatEvent): event is ChatMessage => event.kind === 'message' && event.from === 'agent';

/**
 * The id of the first of her messages the person has not read, which the `N new` line is drawn over: null where none is unread, and
 * where the page holds fewer of her messages than the api counts unread, so no line is drawn over the wrong one.
 * @param events Her chat's events, oldest first.
 * @param unread How many of her messages the api counts unread.
 */
export function newFrom(events: readonly ChatEvent[], unread: number) {
  if (unread < 1) return null;
  const mine = events.filter(hers);
  return unread > mine.length ? null : (mine[mine.length - unread]?.id ?? null);
}

/**
 * The id the read mark is posted through: her latest message, since hers alone go unread; null where she has said nothing.
 * @param events Her chat's events, oldest first.
 */
export const readableFrom = (events: readonly ChatEvent[]) => events.filter(hers).at(-1)?.id ?? null;

/**
 * What the foot of her talk says is under way: she is answering, or being reached while the person's words wait for her; nothing where
 * an ask of hers or a call at work already says where it stands.
 * @param read What of her chat says so (`herWaitRead`).
 */
export const herWait: HerWaitOf = (read) => {
  if (read.asking || read.working) return 'none';
  if (read.answering) return 'answering';
  return read.undelivered && (read.up || read.wakes) ? 'reaching' : 'none';
};

/**
 * What `herWait` reads of her chat: where she is as the api last said, whether words of the person's wait to be handed to her (a
 * message of theirs whose `delivered` is null, another agent's not counted), whether an ask of hers waits on them, and whether her talk
 * ends on a turn with a call at work.
 * @param presence Where she is, as the api last said.
 * @param events Her chat's events, oldest first.
 * @param items The same events as her talk draws them (`chatItems`).
 */
export const herWaitRead = (presence: ChatPresence, events: readonly ChatEvent[], items: readonly ConversationItem<ChatOwn>[]) => {
  const last = items.at(-1);
  return {
    up: presence.up,
    wakes: presence.wakes,
    answering: presence.answering,
    undelivered: events.some((event) => event.kind === 'message' && event.from === 'person' && event.delivered === null),
    asking: asksOpen(events).length > 0,
    working: last?.kind === 'work' && last.running,
  };
};

/** A link read out of her words: the words it was written on, and where it goes. */
type ChatLink = { words: string; href: string };

/** A markdown link in her words: its words, then its address. */
const LINK = /\[([^\]\n]+)\]\(([^()\s]+)\)/g;

/**
 * Whether an address is a page of this board, which the look's filled button leads to through the router: one leading slash and not
 * two, since a protocol-relative address (`//evil.test/x`) begins with a slash and the browser resolves it off this board.
 */
const ours = (href: string) => href.startsWith('/') && !href.startsWith('//');

/**
 * Her words with each link to a page of this board taken out of the sentence and named beside it: `text` reads plain, the link's own
 * words in its place, and `links` holds each address in the order she wrote it, which the panel draws as the canvas's filled buttons
 * under her bubble. A link that leaves the board, and one whose address the board would not open at all, is left in her words as she
 * wrote it, for `Markdown` to draw — a button through the router leads to a route, and those are not routes.
 * @param text Her message's words, as markdown.
 */
export function linksOf(text: string) {
  const links: ChatLink[] = [];
  const plain = text.replace(LINK, (whole: string, words: string, href: string) => {
    if (!ours(href)) return whole;
    links.push({ words, href });
    return words;
  });
  return { text: plain, links };
}

/** A step of a run her words link to, which her talk draws under them as the run's page's own part for it (`ChatBrought`). */
type ChatBrought = { kind: 'brought'; run: string; step: string };

/** A proposal her words link to, which her talk draws under them as the proposal page's own part (`ChatProposal`). */
type ChatBroughtProposal = { kind: 'brought-proposal'; factory: string; name: string };

/** What her talk draws itself, through the family's one escape hatch: an ask of hers, or a step or a proposal her words bring. */
export type ChatOwn = ChatAsk | ChatBrought | ChatBroughtProposal;

/** What a link of hers brings: a step of a run (`broughtOf`) or a proposal (`proposalLinkOf`), keyed for once each; none for another. */
const bringOf = (href: string) => {
  const step = broughtOf(href);
  if (step)
    return { key: `brought:${step.run}/${step.step}`, own: { kind: 'brought', ...step } } satisfies
      | { key: string; own: ChatBrought | ChatBroughtProposal }
      | undefined;
  const proposal = proposalLinkOf(href);
  if (proposal)
    return { key: `brought-proposal:${proposal.factory}/${proposal.name}`, own: { kind: 'brought-proposal', ...proposal } } satisfies
      | { key: string; own: ChatBrought | ChatBroughtProposal }
      | undefined;
  return undefined satisfies { key: string; own: ChatBrought | ChatBroughtProposal } | undefined;
};

/** The steps and proposals the links `links` bring, each once, in the order she wrote them, each with its key. */
const broughtIn = (links: readonly ChatLink[]) => {
  const seen = new Set<string>();
  return links.flatMap((link) => {
    const named = bringOf(link.href);
    if (!named || seen.has(named.key)) return [];
    seen.add(named.key);
    return [named];
  }) satisfies { key: string; own: ChatBrought | ChatBroughtProposal }[];
};

/** One of her calls as a line of a turn: her events carry no input and no result, so a line of hers opens on nothing. */
const lineOf = (call: ChatCall) => ({
  id: call.id,
  tool: call.tool,
  sentence: call.sentence,
  ...(call.fact === undefined ? {} : { fact: call.fact }),
  state: call.state,
});

/**
 * Her words, the person's own, another agent's, or the keeper's quiet line: hers as markdown with her links named beside it
 * (`linksOf`), and another agent's as it stands, under the name it speaks under (`by: 'peer'`).
 */
function saidOf(message: ChatMessage) {
  const drawn = drawnAs(message);
  if (drawn === 'marker') return { kind: 'note', id: message.id, what: 'keeper', words: message.text } satisfies ConversationItem<ChatOwn>;
  if (drawn === 'person')
    return {
      kind: 'said',
      id: message.id,
      who: 'You',
      at: message.at,
      text: message.text,
      markdown: false,
      yours: true,
      links: [],
    } satisfies ConversationItem<ChatOwn>;
  if (drawn === 'peer')
    return {
      kind: 'said',
      id: message.id,
      who: message.name ?? 'An agent',
      by: 'peer',
      at: message.at,
      text: message.text,
      markdown: false,
      yours: false,
      links: [],
    } satisfies ConversationItem<ChatOwn>;
  const { text, links } = linksOf(message.text);
  return {
    kind: 'said',
    id: message.id,
    who: 'Nemia',
    at: message.at,
    text,
    markdown: true,
    yours: false,
    links,
  } satisfies ConversationItem<ChatOwn>;
}

/**
 * Her chat on the one shape the family draws (`lib/conversation.ts`), her adapter onto it: her consecutive calls folded into one `work`
 * item a line a call (`foldChat`), her words and the person's into `said`, the keeper's framing and the rule between two of her
 * sessions into `note`, and a question, a proposal or a permission of hers into `own`, carrying the event her talk draws itself
 * (`drawnAsk`). After her words, an `own` item for each step of a run they link to (`broughtOf`) and each proposal (`proposalLinkOf`),
 * once each, in her order: her talk draws the run's page's, or the proposal page's, own part for it there. An event the board has no
 * drawing for is left out. Pure: a node test proves the whole mapping without a browser.
 * @param events Her chat's events, oldest first.
 */
export function chatItems(events: readonly ChatEvent[]) {
  const out: ConversationItem<ChatOwn>[] = [];
  for (const item of foldChat(events)) {
    if (item.kind === 'turn') {
      out.push({ kind: 'work', id: item.id, lines: item.calls.map(lineOf), running: item.running, ms: item.ms, counts: 'call' });
      continue;
    }
    const event = item.event;
    if (event.kind === 'message') {
      const said = saidOf(event);
      out.push(said);
      if (said.kind === 'said' && !said.yours)
        for (const { key, own } of broughtIn(said.links)) out.push({ kind: 'own', id: `${event.id}:${key}`, own });
    } else if (isAsk(event)) out.push({ kind: 'own', id: event.id, own: event });
    else if (event.kind === 'session')
      out.push({ kind: 'note', id: event.id, what: 'session', words: `A session of hers began — her ${event.attempt}` });
  }
  return out;
}
