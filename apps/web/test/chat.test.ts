/**
 * Nemia's chat where it is pure: the merge of her stream's events by their id, where she is as her face reads it, her calls folded
 * into a turn and that fold mapped onto the one shape the family draws (`chatItems`), the links read out of her words, how an ask of
 * hers is drawn and what is left of one, which of her messages are new, and a message the api would not take, kept in this browser and
 * sent once. Each rule with a fixture that breaks it.
 */
import { beforeAll, describe, test } from 'vitest';
import { teardowns } from 'test-kit/checkpoints';
import assert from 'node:assert/strict';
import { story } from 'test-kit/checkpoints';
import {
  askAnswered,
  broughtOf,
  askInWords,
  askLeft,
  asksOpen,
  CHAT_DOWN,
  changedChat,
  drawnAs,
  drawnAsk,
  chatItems,
  foldChat,
  followChat,
  herWaitRead,
  linksOf,
  mergeChatEvents,
  newFrom,
  presenceOf,
  readableFrom,
  takenChat,
  unreadChat,
  wordsAnswer,
  type ChatAsk,
  type ChatFollowed,
  type ChatItem,
  type ChatMessage,
  type ChatCall,
} from '../src/lib/chatFollowing.ts';
import { turnWords } from '../src/lib/conversation.ts';
import {
  CHAT_OUTBOX_KEY,
  keptAfter,
  parseKept,
  readKept,
  retryKept,
  sendingOnce,
  storeKept,
  withKept,
  withoutKept,
} from '../src/lib/chatOutbox.ts';
import { sendChat } from '../src/lib/api/chat.ts';
import { knowing, personIds, stillSending } from '../src/lib/chatSending.ts';
import { chatHeaderLine, composerButton, composerWords } from '../src/lib/nemia.ts';
import { cuesOf, faceOf, UP, type Presence } from '../src/lib/presence.ts';
import type { StreamLike } from '../src/lib/follow.ts';
import type { AskQuestion, ChatEvent, ChatPresence, PermissionFacts } from '../src/lib/api/chat.ts';
import type { ChatKept } from '../src/lib/chatOutbox.ts';
import { apiAnswers } from './network.ts';
import { refusal as statusOf } from '../.storybook/fixtures/refusal';

const at = (second: number) => new Date(Date.UTC(2026, 9, 15, 17, 40, second)).toISOString();

/** A message of hers, the person's or the keeper's. */
const message = (id: string, second: number, from: 'agent' | 'person' | 'keeper' | 'peer', text: string) =>
  ({
    kind: 'message',
    id,
    at: at(second),
    from,
    text,
  }) satisfies ChatMessage;

/** One tool call of hers. */
const call = (id: string, second: number, state: ChatCall['state'], sentence = 'Read the inbox') =>
  ({
    kind: 'call',
    id,
    at: at(second),
    tool: 'Read',
    sentence,
    state,
  }) satisfies ChatCall;

const up: ChatPresence = { up: true, answering: false, waitsOnYou: 0, unread: 0, wakes: true, whyNot: null };

/** An EventSource as far as `followChat` uses it: its state, the events it sends, and `close`. */
class Stream implements StreamLike {
  readyState = 1;
  readonly #target = new EventTarget();
  addEventListener(type: string, listener: (event: MessageEvent) => void) {
    this.#target.addEventListener(type, listener as EventListener);
  }
  close() {
    this.readyState = 2;
  }
  send(type: string, data: object, id?: string) {
    this.#target.dispatchEvent(new MessageEvent(type, { data: JSON.stringify(data), ...(id === undefined ? {} : { lastEventId: id }) }));
  }
  fire(type: string) {
    this.#target.dispatchEvent(new Event(type));
  }
}

/** Her chat followed on a fresh stream, flushed at once, and what the page holds after each event. */
function followed() {
  let state: ChatFollowed = { ...unreadChat(false), live: true };
  const stream = new Stream();
  const stop = followChat(
    stream,
    (change) => {
      state = change(state);
    },
    { request: (flush) => (flush(), 0), cancel: () => {} },
  );
  return { stream, now: () => state, stop };
}

describe('mergeChatEvents and changedChat: an event of her chat is replaced by its id alone, and a change is taken one at a time', () => {
  test('an event of her chat is replaced by its id alone: the same id twice is one event, the same words under two ids are two', () => {
    const first = mergeChatEvents([], [call('t:1:a', 1, 'running'), message('m:1:b', 2, 'agent', 'One.')]);
    const moved = mergeChatEvents(first, [call('t:1:a', 1, 'done')]);
    assert.deepEqual(
      moved.map((e) => e.id),
      ['t:1:a', 'm:1:b'],
      'the call is replaced where it stands, never drawn twice',
    );
    assert.equal((moved[0] as ChatCall).state, 'done', 'with its later state');
    const twice = mergeChatEvents([], [message('k:1:x', 3, 'keeper', 'Same words'), message('p:1:y', 4, 'person', 'Same words')]);
    assert.equal(twice.length, 2, 'the same words under two ids are two events');
  });
  test('REFUSED: a merge keyed by the kind beside the id, as a step transcript is, draws a call whose state moved twice', () => {
    const keyed = (known: readonly ChatEvent[], incoming: readonly ChatEvent[]) => {
      const merged = [...known];
      const where = new Map(merged.map((e, i) => [`${e.kind}:${e.id}:${JSON.stringify(e)}`, i]));
      for (const e of incoming) {
        const key = `${e.kind}:${e.id}:${JSON.stringify(e)}`;
        const i = where.get(key);
        if (i === undefined) merged.push(e);
        else merged[i] = e;
      }
      return merged satisfies ChatEvent[];
    };
    const known = [call('t:1:a', 1, 'running')];
    assert.equal(keyed(known, [call('t:1:a', 1, 'done')]).length, 2, 'the mutant draws the call twice');
    assert.equal(mergeChatEvents(known, [call('t:1:a', 1, 'done')]).length, 1, 'the rule draws it once');
  });
  test('a change is taken one at a time: the presence of the later frame wins, and the events of both are held', () => {
    const held = [
      { kind: 'presence' as const, presence: up },
      { kind: 'events' as const, events: [message('m:1', 1, 'agent', 'One.')] },
    ];
    const after = held.reduce(changedChat, unreadChat(false));
    assert.deepEqual(after.presence, up);
    assert.equal(after.events.length, 1);
  });
});

/** A storage of this process's own, or one that refuses every call. */
function storage(refuses = false) {
  const held = new Map<string, string>();
  const refuse = () => {
    throw new Error('storage is refused');
  };
  // oxlint-disable-next-line landmines-testing/no-test-doubles -- Node has no localStorage: the browser's global, put and taken back
  Reflect.set(globalThis, 'localStorage', {
    getItem: (key: string) => (refuses ? refuse() : (held.get(key) ?? null)),
    setItem: (key: string, value: string) => (refuses ? refuse() : void held.set(key, value)),
    removeItem: (key: string) => (refuses ? refuse() : void held.delete(key)),
  });
  return { held } satisfies { held: Map<string, string> };
}

describe('chatOutbox: a message the api would not take is kept in this browser, and sent once', () => {
  const [first, second] = [
    { text: 'Approve the land', at: at(0) },
    { text: 'And the next one', at: at(1) },
  ] satisfies ChatKept[];
  test('the messages the api would not take are kept in this browser, read back, and forgotten once none is left', () => {
    const { held } = storage();
    assert.deepEqual(readKept(), []);
    storeKept([first, { ...second, refused: 'Say who you are first.' }]);
    assert.equal(held.has(CHAT_OUTBOX_KEY), true, 'under their one key');
    assert.deepEqual(readKept(), [first, { ...second, refused: 'Say who you are first.' }]);
    storeKept([]);
    assert.equal(held.has(CHAT_OUTBOX_KEY), false);
  });
  test('REFUSED: a storage that throws on every call, and words that are no kept message, keep nothing and say so', () => {
    storage(true);
    storeKept([first]);
    assert.deepEqual(readKept(), [], 'a refused storage is swallowed, and keeps nothing');
    storeKept([]);
    storage();
    for (const raw of ['not json', '[]', '{}', '{"text":"","at":"x"}', '{"text":"x"}', '[{"text":"x"}]'])
      assert.deepEqual(parseKept(raw), [], raw);
    assert.deepEqual(
      parseKept('[{"text":"x"},{"text":"x","at":"y","more":1}]'),
      [{ text: 'x', at: 'y' }],
      'one that is none leaves the rest',
    );
    assert.deepEqual(parseKept('[{"text":"x","at":"y","refused":""}]'), [{ text: 'x', at: 'y' }], 'a refusal with no words is none');
    assert.deepEqual(parseKept('{"text":"x","at":"y"}'), [{ text: 'x', at: 'y' }], 'the one message a browser held before it kept several');
  });
  test('REFUSED: a second message that did not go takes no other’s place, and one taken leaves the rest', () => {
    const both = withKept([second], first);
    assert.deepEqual(both, [first, second], 'oldest first, whichever failed first');
    const again = { ...first, refused: 'Say who you are first.' };
    assert.deepEqual(withKept(both, again), [again, second], 'one that fails again stands where it stood');
    assert.deepEqual(withoutKept(both, second.at), [first]);
  });
  test('a message the api refused says why and is not sent again; one nothing answered, or a 5xx, is lost and tried again', async () => {
    await import('./tsx.ts');
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { ChatKeptMessage } = await import('../src/components/nemia/chat/ChatKept.tsx');
    const draw = (kept: ChatKept) =>
      renderToStaticMarkup(
        createElement(ChatKeptMessage, {
          kept,
          sending: false,
          onAgain: () => undefined,
          onEdit: () => undefined,
          onDiscard: () => undefined,
        }),
      );
    const WHY = 'The words came with no token: sign in on the token page.';
    let requests = 0;
    let answer: () => Promise<Response> = async () => new Response(null, { status: 204 });
    let counted: (() => void) | undefined;
    apiAnswers(async () => {
      requests += 1;
      counted?.();
      return answer();
    });
    const json = { 'content-type': 'application/json' };
    const failureOf = (text: string) =>
      sendChat(text).then(
        () => assert.fail('the api took it'),
        (failure: unknown) => failure,
      );
    const aBeatPastTheBound = 30;
    const retried = (text: string, until: number) =>
      new Promise<{ requests: number; refused: unknown }>((resolve) => {
        requests = 0;
        let stop = () => undefined as void;
        const done = (refused: unknown) => {
          stop();
          counted = undefined;
          setTimeout(() => resolve({ requests, refused }), aBeatPastTheBound);
        };
        counted = () => {
          if (requests >= until) done(undefined);
        };
        stop = retryKept(() => sendChat(text), 2, done);
      });
    try {
      answer = async () => new Response(JSON.stringify(statusOf(422, WHY)), { status: 422, headers: json });
      const refused = keptAfter('Approve the land', at(0), await failureOf('Approve the land'));
      assert.deepEqual(refused, { text: 'Approve the land', at: at(0), refused: WHY }, 'a 4xx is a refusal, in the api’s words');
      const html = draw(refused);
      assert.match(html, new RegExp(`data-chat-kept-why="refused"[^>]*>${WHY}<`), 'its line is the api’s own words');
      assert.doesNotMatch(html, /lost the daemon/);
      for (const button of ['Send again', 'Edit', 'Discard']) assert.match(html, new RegExp(`>${button}<`), button);
      const once = await retried('Approve the land', 2);
      assert.equal(once.requests, 1, 'a refused message is never sent again on its own');
      assert.ok(once.refused !== undefined, 'and its refusal is handed back');

      for (const [why, lost] of [
        ['nothing answered', async () => Promise.reject(new TypeError('Failed to fetch'))],
        ['a 5xx', async () => new Response(JSON.stringify(statusOf(500, 'The store is busy.')), { status: 503, headers: json })],
      ] as const) {
        answer = lost;
        const kept = keptAfter('Approve the land', at(0), await failureOf('Approve the land'));
        assert.deepEqual(kept, { text: 'Approve the land', at: at(0) }, `${why}: the board lost the daemon`);
        assert.match(draw(kept), /data-chat-kept-why="lost"[^>]*>The board lost the daemon/, `${why}: today’s words`);
        const again = await retried('Approve the land', 3);
        assert.ok(again.requests >= 3, `${why}: it is tried again on its own`);
        assert.equal(again.refused, undefined);
      }
    } finally {
      counted = undefined;
    }
  });
  test('a kept message reaches her once: a second try while the first is in flight is the first, and the next call tries again', async () => {
    let calls = 0;
    let settle: (() => void) | undefined;
    const send = () => {
      calls += 1;
      return new Promise<string>((resolve) => {
        settle = () => resolve('sent');
      });
    };
    const first = sendingOnce(at(0), send);
    const second = sendingOnce(at(0), send);
    assert.equal(calls, 1, 'the api coming back, the stream opening and the pace all try it: it is sent once');
    settle!();
    assert.deepEqual(await Promise.all([first, second]), ['sent', 'sent']);
    await sendingOnce(at(0), () => Promise.resolve('again'));
    assert.equal(calls, 1, 'and once the flight is over the next call runs its own send');
  });
  test('REFUSED: a send with no guard sends a kept message twice', async () => {
    let calls = 0;
    const send = () => {
      calls += 1;
      return Promise.resolve('sent');
    };
    await Promise.all([send(), send()]);
    assert.equal(calls, 2, 'without the guard the api takes it twice');
    calls = 0;
    const held = new Promise<string>(() => undefined);
    void sendingOnce(at(0), () => {
      calls += 1;
      return held;
    });
    void sendingOnce(at(0), () => {
      calls += 1;
      return held;
    });
    assert.equal(calls, 1);
    assert.equal(await sendingOnce(at(1), () => Promise.resolve('another')), 'another', 'another message waits on no flight but its own');
  });
});

/** One question, its two choices explained: the ask of the canvas's board 7. */
const EXPLAINED: AskQuestion = {
  question: 'What the board shows as an old closeout’s one line?',
  header: 'Summary',
  options: [
    { label: 'Cut it on read', description: 'The first line, cut at a word to 120 characters.', recommended: true },
    { label: 'First line as it is', description: 'The board cuts it by its layout.', recommended: false },
  ],
  multiSelect: false,
};

/** The same question with nothing to explain: her proposal's two actions, boards 5 and 6. */
const PLAIN: AskQuestion = { ...EXPLAINED, options: EXPLAINED.options.map((option) => ({ ...option, description: '  ' })) };

/** An ask of hers in her chat, waiting on the person. */
const asked = (kind: 'question' | 'proposal', questions: readonly AskQuestion[], chose?: Record<string, string>) =>
  ({
    kind,
    id: `q:${kind}`,
    at: at(2),
    call: kind,
    text: 'The run waits at its gate until you answer.',
    questions,
    ...(chose === undefined ? {} : { chose, choseAt: at(3) }),
  }) satisfies ChatAsk;

describe('drawnAsk, askAnswered, asksOpen and askInWords: an ask of hers drawn, answered, left open, and answered in words', () => {
  test('an ask is drawn by what its choices carry: the actions of a proposal, one question’s form, or the flow of several', () => {
    assert.equal(drawnAsk([PLAIN]), 'actions');
    assert.equal(drawnAsk([EXPLAINED]), 'form', 'a choice that explains itself is a row of the form, never a button');
    assert.equal(drawnAsk([PLAIN, PLAIN]), 'many', 'several questions take the flow whatever their choices carry');
    assert.equal(drawnAsk([EXPLAINED, EXPLAINED]), 'many');
    assert.equal(drawnAsk([{ ...PLAIN, options: [...PLAIN.options, EXPLAINED.options[0]] }]), 'form', 'one explained choice is enough');
    assert.equal(drawnAsk([]), 'actions', 'a question with no choice at all is nothing to form');
  });
  test('a question is answered by a choice or by words with something in them, and what is left is said in the recap', () => {
    const question = EXPLAINED.question;
    assert.equal(askAnswered({ question, labels: ['Cut it on read'] }), true);
    assert.equal(askAnswered({ question, labels: [] }), false, 'nothing chosen');
    assert.equal(askAnswered(undefined), false);
    assert.equal(askAnswered({ question, words: 'Neither: cut it on write' }), true);
    assert.equal(askAnswered({ question, words: '   ' }), false, 'blank words answer nothing');
    assert.equal(
      askAnswered({ question, words: '', labels: ['Cut it on read'] }),
      false,
      'the words are the answer once they are the pick',
    );
    assert.equal(askLeft(2), '2 not answered');
    assert.equal(askLeft(0), 'All answered');
  });
  test('the asks waiting on the person are those with no choice on them: one answered waits on nobody', () => {
    const open = asked('question', [EXPLAINED]);
    const done = asked('proposal', [PLAIN], { [PLAIN.question]: 'Cut it on read' });
    assert.deepEqual(
      asksOpen([message('m:1', 1, 'agent', 'One.'), open, done]).map((ask) => ask.id),
      ['q:question'],
    );
    assert.deepEqual(asksOpen([done]), [], 'answered: the composer asks for nothing');
    const cut = { ...asked('question', [EXPLAINED]), cutAt: at(4) };
    assert.deepEqual(asksOpen([cut]), [], 'her call was cut with nothing answered: nothing of hers is held open for it');
    assert.equal(askInWords([cut]), undefined, 'so the composer is what it always is, and what they write is said to her');
  });
  test('the composer\u2019s own words answer one question drawn as the form, and no proposal, no flow and no two at once', () => {
    const form = asked('question', [EXPLAINED]);
    const proposal = asked('proposal', [PLAIN]);
    const many = { ...asked('question', [EXPLAINED, EXPLAINED]), id: 'q:many', call: 'many' };
    assert.equal(askInWords([message('m:1', 1, 'agent', 'One.'), form])?.call, 'question');
    assert.equal(askInWords([proposal]), undefined, 'a proposal\u2019s buttons say its choices whole: they take no words of theirs');
    assert.equal(askInWords([many]), undefined, 'several questions are answered in the flow, which has a row for their words');
    assert.equal(askInWords([form, proposal]), undefined, 'two asks at once: their words would name no question');
    assert.equal(askInWords([asked('question', [EXPLAINED], { [EXPLAINED.question]: 'Cut it on read' })]), undefined, 'answered already');
    assert.equal(askInWords([]), undefined);
    assert.deepEqual(wordsAnswer(form, 'Neither: cut it on write'), [{ question: EXPLAINED.question, words: 'Neither: cut it on write' }]);
  });
});

/** A call of hers that would prompt, as the SDK hands it over: its one question, its three choices, and the facts drawn over them. */
const PERMISSION_QUESTION: AskQuestion = {
  question: 'Claude wants to run a command',
  header: 'Permission',
  options: [
    { label: 'Allow once', description: 'Run this call, and ask again next time.', recommended: false },
    { label: 'Always allow', description: 'Run it, and calls like it, without asking.', recommended: false },
    { label: 'Deny', description: 'Refuse the call; she is told it was refused.', recommended: false },
  ],
  multiSelect: false,
};

/** The facts the SDK handed over with the call, every one of them there. */
const FACTS: PermissionFacts = {
  tool: 'Bash',
  command: 'rm -rf  ./dist && echo "done"',
  title: PERMISSION_QUESTION.question,
  description: 'Removes the build folder',
  decisionReason: 'No rule allows Bash(rm *)',
  blockedPath: '/srv/project/dist',
  always: true,
  defaultToNo: false,
};

/** A permission of hers waiting on the person, carrying `facts`, its choice on it where one was made. */
const permission = (facts: PermissionFacts = FACTS, chose?: Record<string, string>) =>
  ({
    kind: 'permission',
    id: 'q:permission',
    at: at(2),
    call: 'permission',
    text: PERMISSION_QUESTION.question,
    questions: [PERMISSION_QUESTION],
    permission: facts,
    ...(chose === undefined ? {} : { chose, choseAt: at(3) }),
  }) satisfies ChatAsk;

describe('a permission of hers is an ask: waiting, drawn as the form, answered in words, and tagged by what it asks', () => {
  test('it is an ask that waits on the person until they answer it, drawn as one question’s form', () => {
    const open = permission();
    assert.equal(drawnAsk(open.questions), 'form', 'its choices explain themselves: the form, never a proposal’s buttons');
    assert.deepEqual(
      asksOpen([message('m:1', 1, 'agent', 'One.'), open]).map((ask) => ask.kind),
      ['permission'],
    );
    assert.equal(asksOpen([permission(FACTS, { [PERMISSION_QUESTION.question]: 'Deny' })]).length, 0, 'answered: it waits on nobody');
    assert.equal(asksOpen([{ ...open, cutAt: at(4) }]).length, 0, 'its call cut: nothing is held open for it');
  });
  test('the composer’s words answer it, and the words are the answer filed', () => {
    const open = permission();
    assert.equal(askInWords([open])?.kind, 'permission');
    assert.deepEqual(wordsAnswer(open, 'Not in dist, use out/'), [
      { question: PERMISSION_QUESTION.question, words: 'Not in dist, use out/' },
    ]);
    assert.equal(askInWords([open, asked('question', [EXPLAINED])]), undefined, 'beside a question of hers, the words would name neither');
  });
  test('her adapter hands it to her talk as her own, carrying its facts', () => {
    const [own] = chatItems([permission()]);
    if (own?.kind !== 'own') throw new Error('a permission of hers is her own to draw');
    assert.equal(own.own.kind === 'permission' ? own.own.permission.command : undefined, FACTS.command);
  });
  test('its tag says it asks to run while it waits, a question asking, and that it was answered once chosen', async () => {
    await import('./tsx.ts');
    const { askTag } = await import('../src/components/nemia/chat/ChatAsk.tsx');
    assert.deepEqual(askTag(permission()), { words: 'Asks to run', hue: 'yours' });
    assert.deepEqual(askTag(asked('question', [EXPLAINED])), { words: 'asking', hue: 'yours' });
    assert.deepEqual(askTag(permission(FACTS, { [PERMISSION_QUESTION.question]: 'Allow once' })), { words: 'Answered', hue: 'grey' });
  });
  test('drawn, it shows what the SDK handed over and the command as typed, Deny picked where the SDK leans to no', async () => {
    await import('./tsx.ts');
    const { createElement } = await import('react');
    const { renderToStaticMarkup } = await import('react-dom/server');
    const { ChatAsk: Drawn } = await import('../src/components/nemia/chat/ChatAsk.tsx');
    const draw = (ask: ChatAsk) => renderToStaticMarkup(createElement(Drawn, { ask, onAnswer: () => undefined }));
    const html = draw(permission());
    assert.match(html, /data-chat-ask="form"/);
    assert.match(html, /data-chat-tag="asks to run"/);
    assert.match(html, /Claude wants to run a command/);
    assert.match(html, /data-chat-permission="description"[^>]*>Removes the build folder</);
    assert.match(html, /data-chat-permission="reason"[^>]*>No rule allows Bash\(rm \*\)</);
    assert.match(html, /data-chat-permission="path"[^>]*>\/srv\/project\/dist</);
    assert.match(html, /data-chat-permission="command"[^>]*>rm -rf {2}\.\/dist &amp;&amp; echo &quot;done&quot;</, 'the command as typed');
    assert.match(html, /data-chat-option="Always allow"/);
    assert.match(html, /disabled=""/, 'nothing is picked where the SDK does not lean, so the Answer is off');

    const leans = draw(permission({ ...FACTS, defaultToNo: true }));
    assert.match(leans, /data-chat-option="Deny"[^>]*data-selected="true"/, 'Deny is picked before the person picks');
    assert.doesNotMatch(leans, /disabled=""/, 'and the Answer is on');

    const bare = draw(permission({ tool: 'Bash', always: true, defaultToNo: false }));
    assert.doesNotMatch(bare, /data-chat-permission=/, 'what the SDK did not hand over is not drawn');
    assert.doesNotMatch(draw(permission(FACTS, { [PERMISSION_QUESTION.question]: 'Deny' })), /data-chat-option=/, 'answered: the record');
  });
});

describe('her chat followed on one stream: what it does not read is said and the stream goes on, where she is replaced, her events merged and her asks read whole, then a notice, and the end', () => {
  let stream!: Stream;
  let now!: () => ChatFollowed;
  let stop!: () => void;
  beforeAll(() => {
    const t = teardowns();
    ({ stream, now, stop } = followed());
    return t.end;
  });
  const s = story(test);
  s.test('REFUSED: data of a shape her chat does not send changes nothing, and is said, naming its key, as a notice', () => {
    stream.send('chat', { kind: 'message', id: 'm:1', at: at(1) });
    stream.send('presence', { up: 'yes' });
    assert.deepEqual(now().events, []);
    assert.deepEqual(now().presence, CHAT_DOWN);
    assert.match(now().retrying ?? '', /\bup\b/, 'the last said, in the words of its decode, which name the key');
    assert.deepEqual([now().error, now().live, stream.readyState], [null, true, 1], 'a notice, not an end: the stream goes on');
    stream.fire('open');
  });
  s.test("her stream's frames reach the page: presence replaces where she is, a chat event merges by its id, and the cursor moves", () => {
    assert.deepEqual(now().presence, CHAT_DOWN);
    stream.send('presence', up, '1.0.0.0.0');
    assert.deepEqual(now().presence, up);
    assert.equal(now().cursor, '1.0.0.0.0');
    stream.send('chat', call('t:1:a', 1, 'running'), '1.1.0.0.0');
    stream.send('chat', call('t:1:a', 1, 'done'), '1.2.0.0.0');
    assert.equal(now().events.length, 1, 'the call is one event, its state moved');
    assert.equal((now().events[0] as ChatCall).state, 'done');
    assert.equal(now().cursor, '1.2.0.0.0');
  });
  s.test('REFUSED: an ask whose questions are of another shape changes nothing', () => {
    const before = now().events;
    stream.send('chat', { ...asked('question', []), questions: [{ question: 'Which?', header: 'H', options: [{ label: 'One' }] }] });
    stream.send('chat', { ...asked('proposal', []), questions: 'none' });
    assert.deepEqual(now().events, before);
    assert.equal(now().events.length, 1, 'the call alone');
  });
  s.test("an ask her stream sends is read whole — its questions, the choices and the person's answer on it", () => {
    stream.send('chat', { ...asked('question', [EXPLAINED]), cutAt: at(4) });
    stream.send('chat', asked('proposal', [PLAIN], { [PLAIN.question]: 'Cut it on read' }));
    const events = now().events;
    assert.deepEqual(
      events.map((event) => event.kind),
      ['call', 'question', 'proposal'],
    );
    const [, one, two] = events;
    assert.deepEqual(one?.kind === 'question' ? one.questions : [], [EXPLAINED], 'the questions are read as she asked them');
    assert.equal(one?.kind === 'question' ? one.cutAt : undefined, at(4), 'and a call cut with nothing answered says when it was');
    assert.deepEqual(two?.kind === 'proposal' ? two.chose : undefined, { [PLAIN.question]: 'Cut it on read' });
    assert.equal(two?.kind === 'proposal' ? two.choseAt : undefined, at(3));
  });
  s.test('a read the api makes again is a notice the next connection clears, and one it will not make again is the end', () => {
    stream.send('unreadable', { error: 'Her chat is unreadable.', retrying: true });
    assert.deepEqual(
      [now().retrying, now().error, now().live],
      ['Her chat is unreadable.', null, true],
      "a read the api makes again is a notice apart from an end, in the api's own words, and keeps the stream",
    );
    stream.fire('open');
    assert.deepEqual([now().retrying, now().error], [null, null], 'and a connection made clears what the last one said');
    stream.send('unreadable', { error: 'Her chat is gone.', retrying: false });
    assert.deepEqual(
      [now().error, now().retrying, now().live],
      ['Her chat is gone.', null, false],
      'one it will not make again is the end',
    );
    stop();
    assert.equal(stream.readyState, 2);
  });
});

describe("presenceOf: the runs that wait on the person are the run list's count, whatever the api's presence adds up", () => {
  const stale: ChatPresence = { ...up, waitsOnYou: 4 };
  test('a run list of none waiting, beside a presence that still says four, says no run waits', () => {
    const presence = presenceOf(stale, false, 0, []);
    assert.equal(presence.runsWaiting, 0);
    assert.deepEqual(cuesOf(presence), [], 'no cue claims what the Runs page does not');
    assert.equal(faceOf(presence), 'idle');
  });
  test('two waiting on the run list say two, whatever the presence says', () => {
    for (const said of [0, 2, 4])
      assert.equal(presenceOf({ ...up, waitsOnYou: said }, false, 2, []).runsWaiting, 2, `the presence said ${said}`);
    assert.deepEqual(
      cuesOf(presenceOf(stale, false, 2, [])).map((cue) => cue.words),
      ['2 wait on you'],
    );
  });
  test('her asks unanswered are counted from her chat and said apart, never added into the runs', () => {
    const open = asked('question', [EXPLAINED]);
    const done = asked('proposal', [PLAIN], { [PLAIN.question]: 'Cut it on read' });
    const presence = presenceOf(stale, false, 2, [open, done]);
    assert.deepEqual([presence.runsWaiting, presence.asksWaiting], [2, 1]);
    assert.deepEqual(
      cuesOf(presence).map((cue) => cue.words),
      ['2 wait on you', '1 ask of hers'],
    );
    const asksAlone = presenceOf(stale, false, 0, [open]);
    assert.equal(faceOf(asksAlone), 'surprised', 'an ask of hers still waits on the person');
    assert.deepEqual(
      cuesOf(asksAlone).map((cue) => cue.words),
      ['1 ask of hers'],
    );
  });
});

describe('presenceOf, composerWords and composerButton: where she is, and what the composer offers for it', () => {
  test("her presence is the api's and this browser's kept message — resting where her session is not up and a message wakes her, down where none can", () => {
    assert.deepEqual(presenceOf(up, false, 0, []), {
      runsWaiting: 0,
      asksWaiting: 0,
      notSent: false,
      down: false,
      resting: false,
      cannotStart: null,
      answering: false,
      unread: 0,
    });
    const resting = presenceOf({ ...up, up: false }, false, 0, []);
    assert.deepEqual([resting.down, resting.resting], [false, true], 'not up, and a message wakes her: resting');
    assert.equal(faceOf(resting), 'sleepy');
    const down = presenceOf({ ...up, up: false, wakes: false }, false, 0, []);
    assert.deepEqual([down.down, down.resting], [true, false], 'not up, and nothing can wake her: down');
    assert.equal(
      presenceOf({ ...up, up: false, wakes: false, whyNot: 'the keeper was refused' }, false, 0, []).cannotStart,
      'the keeper was refused',
      'and why is the words the api gave',
    );
    assert.equal(presenceOf(up, true, 0, []).notSent, true, 'a message this browser kept is hers to say');
    assert.equal(faceOf(presenceOf(up, true, 0, [])), 'unsure');
    const every: Presence = presenceOf({ up: true, answering: true, waitsOnYou: 2, unread: 3, wakes: true, whyNot: null }, true, 2, []);
    assert.deepEqual(every, {
      runsWaiting: 2,
      asksWaiting: 0,
      notSent: true,
      down: false,
      resting: false,
      cannotStart: null,
      answering: true,
      unread: 3,
    });
    assert.equal(faceOf(every), 'surprised', 'what waits on a person comes first in the owner’s order');
  });
  test('her face reads her session, never a binding: bound or not, a session that is up is up', () => {
    assert.equal(presenceOf(up, false, 0, []).down, false, 'her session is up, so she is');
    assert.equal(faceOf(presenceOf(up, false, 0, [])), 'idle');
  });
  test('the composer invites what where she is asks for, and offers the stop while she answers', () => {
    assert.equal(composerWords(UP), 'Ask Nemia');
    assert.equal(composerWords({ ...UP, answering: true }), 'Write the next one, or stop her');
    assert.equal(composerWords({ ...UP, down: true }), 'Write now; she reads it later');
    assert.equal(composerWords({ ...UP, resting: true }), 'Write to wake her');
    assert.equal(chatHeaderLine(undefined, { ...UP, resting: true }), 'Resting', 'her header says she rests, never down');
    assert.equal(chatHeaderLine(undefined, { ...UP, down: true, cannotStart: 'x' }), 'Stuck', 'her header says she is stuck');
    assert.equal(chatHeaderLine(undefined, { ...UP, down: true }), 'Down', 'down with no reason given is not stuck');
    const unread = { ...UP, down: true };
    assert.equal(chatHeaderLine(undefined, unread, true), 'Reading…', 'before the first read nothing says she is down');
    assert.equal(composerWords(unread, false, false, true), 'Ask Nemia', 'nor that she reads it later');
    assert.equal(composerWords({ ...UP, notSent: true }), 'Waiting for the daemon');
    assert.equal(composerWords({ ...UP, notSent: true, down: true, answering: true }), 'Waiting for the daemon', 'nowhere to send it');
    assert.equal(
      composerWords({ ...UP, notSent: true }, false, true),
      'Send again, edit or discard the message above',
      'the api answered and refused it: no daemon is waited on',
    );
    assert.equal(composerWords({ ...UP, asksWaiting: 1 }, true), 'Or answer in your own words', 'a question of hers waits on them');
    assert.equal(composerWords({ ...UP, answering: true }, true), 'Or answer in your own words', 'her turn is held by the question');
    assert.equal(composerWords({ ...UP, down: true }, true), 'Write now; she reads it later', 'no session holds the question');
  });
  test("the composer's button is the stop while she answers, and the send every other time", () => {
    assert.equal(composerButton({ ...UP, answering: true }), 'stop');
    assert.equal(composerButton(UP), 'send', 'no turn of hers to end');
    assert.equal(composerButton({ ...UP, down: true }), 'send');
    assert.equal(composerButton({ ...UP, unread: 2 }), 'send');
    assert.equal(
      composerButton({ ...UP, answering: true, notSent: true }),
      'send',
      'a message this browser kept means the api is not there to be asked for a stop either',
    );
  });
});

describe('stillSending and herWaitRead: the words sent and not answered, and what of her chat says something is under way', () => {
  const at = '2026-10-15T17:40:00.000Z';
  const mine = (id: string, text: string, delivered: string | null = at) =>
    ({ kind: 'message', id, at, from: 'person', text, delivered }) satisfies ChatEvent;
  const sent = (id: string, text: string, known: readonly ChatEvent[] = []) => ({ id, text, at, known: personIds(known) });
  const left = (sending: Parameters<typeof stillSending>[0], events: readonly ChatEvent[]) =>
    stillSending(sending, events).map((one) => one.id);

  test('words sent stand until a message of the person’s with those words comes, whichever of the stream and the answer is first', () => {
    assert.deepEqual(left([sent('a', 'go')], []), ['a']);
    assert.deepEqual(left([sent('a', 'go')], [mine('p:1', 'go on')]), ['a'], 'other words settle nothing');
    assert.deepEqual(left([sent('a', 'go')], [mine('p:1', 'go')]), []);
  });
  test('REFUSED: the same words said before do not settle a send, and one message settles one send', () => {
    const before = mine('p:0', 'go');
    assert.deepEqual(left([sent('a', 'go', [before])], [before]), ['a']);
    assert.deepEqual(left([sent('a', 'go', [before]), sent('b', 'go', [before])], [before, mine('p:1', 'go')]), ['b']);
  });
  test('REFUSED: the same words in a history read after the send do not settle it, and the send’s own message then does', () => {
    const before = mine('p:0', 'yes');
    const out = [sent('a', 'yes')];
    assert.deepEqual(left(out, [before]), [], 'unknown, they would');
    const read = knowing(out, personIds([before]));
    assert.deepEqual(left(read, [before]), ['a']);
    assert.deepEqual(left(read, [before, mine('p:1', 'yes')]), []);
  });
  test('REFUSED: a send’s late answer does not take back that she was handed the message', () => {
    const chat = { ...unreadChat(false), events: [mine('p:1', 'go')] };
    assert.deepEqual(takenChat(chat, mine('p:1', 'go', null)).events, [mine('p:1', 'go')]);
    assert.deepEqual(takenChat(unreadChat(false), mine('p:1', 'go', null)).events, [mine('p:1', 'go', null)]);
  });
  test('words wait to be handed to her where a message of the person’s was not delivered, never another agent’s', () => {
    const read = (events: readonly ChatEvent[]) => herWaitRead({ ...CHAT_DOWN, up: true }, events, chatItems(events));
    assert.equal(read([mine('p:1', 'go', null)]).undelivered, true);
    assert.equal(read([mine('p:1', 'go')]).undelivered, false);
    assert.equal(read([{ ...mine('p:1', 'go', null), from: 'peer', name: 'reviewer' }]).undelivered, false);
  });
  test('a call at work is hers to show only where the talk ends on it', () => {
    const call = { kind: 'call', id: 'c:1', at, tool: 'Read', sentence: 'Read a file', state: 'running' } satisfies ChatEvent;
    const read = (events: readonly ChatEvent[]) => herWaitRead({ ...CHAT_DOWN, answering: true }, events, chatItems(events));
    assert.equal(read([call]).working, true);
    assert.equal(read([{ ...call, state: 'done' }]).working, false);
    assert.equal(read([call, mine('p:1', 'and then?')]).working, false);
  });
});

describe('foldChat, newFrom, linksOf, drawnAs and chatItems: her events as the page draws them', () => {
  test('her consecutive calls fold into one turn, in the order they came, and a turn with a call at work or waiting is running', () => {
    const folded = foldChat([
      message('p:1', 1, 'person', 'What is waiting on me?'),
      call('t:1:a', 2, 'done', 'Read the inbox'),
      call('t:1:b', 3, 'done', 'Read the factories'),
      call('t:1:c', 136, 'done', 'Read the runs that wait'),
      message('m:1:d', 140, 'agent', 'Two gates.'),
    ]);
    assert.deepEqual(
      folded.map((item) => item.kind),
      ['event', 'turn', 'event'],
    );
    const turn = folded[1] as Extract<ChatItem, { kind: 'turn' }>;
    assert.deepEqual(
      turn.calls.map((c) => c.sentence),
      ['Read the inbox', 'Read the factories', 'Read the runs that wait'],
      'the turn keeps the order they came in',
    );
    assert.equal(turn.running, false);
    assert.equal(turnWords(turn.ms, turn.calls.length, 'call'), 'Worked for 2m 14s · 3 calls');
    const live = foldChat([call('t:1:a', 2, 'done'), call('t:1:b', 3, 'running')])[0] as Extract<ChatItem, { kind: 'turn' }>;
    assert.equal(live.running, true, 'a turn whose call is at work is still running');
    assert.equal(
      (foldChat([call('t:1:a', 2, 'waits')])[0] as Extract<ChatItem, { kind: 'turn' }>).running,
      true,
      'and one whose call waits on a person',
    );
    const apart = foldChat([call('t:1:a', 2, 'done'), message('m:1:b', 3, 'agent', 'Done.'), call('t:1:c', 4, 'done')]);
    assert.equal(apart.filter((item) => item.kind === 'turn').length, 2, 'calls either side of her words are two turns');
  });
  test('the line that says what is new is drawn over the first of her messages the person has not read', () => {
    const events = [
      message('m:1:a', 1, 'agent', 'One.'),
      message('p:1:b', 2, 'person', 'Mine.'),
      message('m:1:c', 3, 'agent', 'Two.'),
      message('m:1:d', 4, 'agent', 'Three.'),
    ];
    assert.equal(newFrom(events, 2), 'm:1:c', "the person's own message is never counted unread");
    assert.equal(newFrom(events, 0), null);
    assert.equal(newFrom(events, 9), null, 'a page holding fewer of hers than the api counts draws no line');
    assert.equal(readableFrom(events), 'm:1:d', 'the mark is posted through her latest');
    assert.equal(readableFrom([message('p:1:b', 2, 'person', 'Mine.')]), null, 'and through nothing where she has said nothing');
  });
  test('a link of hers to a page of the board is taken out of the sentence and named beside it; one that leaves the board stays in it', () => {
    const read = linksOf('Two gates. [Read the review](/runs/r-1) and [Read the design](/runs/r-2).');
    assert.equal(read.text, 'Two gates. Read the review and Read the design.', 'the sentence reads plain');
    assert.deepEqual(read.links, [
      { words: 'Read the review', href: '/runs/r-1' },
      { words: 'Read the design', href: '/runs/r-2' },
    ]);
    const away = linksOf('[Open the pull request](https://example.test/pr/25)');
    assert.deepEqual(away.links, [], 'a button through the router leads to a route, and that is none');
    assert.equal(away.text, '[Open the pull request](https://example.test/pr/25)', 'so it is left for Markdown to draw');
    const refused = linksOf('[Run it](javascript:doIt)');
    assert.deepEqual(refused.links, []);
    assert.equal(refused.text, '[Run it](javascript:doIt)', 'and so is one whose address Markdown empties');
    const relative = linksOf('[Open it](//evil.test/x)');
    assert.deepEqual(relative.links, [], 'a protocol-relative address is no route of this board, whatever its first character');
    assert.equal(relative.text, '[Open it](//evil.test/x)', 'so it too is left in her words');
    assert.deepEqual(linksOf('Nothing to open here.'), { text: 'Nothing to open here.', links: [] });
  });
  test("only an outbox entry is drawn as the person's bubble: the keeper's words are a quiet marker, and hers are hers", () => {
    assert.equal(drawnAs(message('k:1:x', 1, 'keeper', 'The person writes from the board: hi')), 'marker');
    assert.equal(drawnAs(message('p:1:y', 2, 'person', 'hi')), 'person');
    assert.equal(drawnAs(message('m:1:z', 3, 'agent', 'Two gates.')), 'agent');
    assert.notEqual(
      drawnAs(message('k:1:x', 1, 'keeper', 'The person writes from the board: hi')),
      'person',
      "a keeper's words drawn as the person's would put the framing sentence in their mouth",
    );
  });
  test("another agent's words are drawn as that agent's, never as the person's, and go unread by nothing", () => {
    const peer: ChatMessage = { ...message('o:1:p', 4, 'peer', 'Seen from the operator: the gate holds.'), name: 'operator' };
    assert.equal(drawnAs(peer), 'peer');
    assert.notEqual(drawnAs(peer), 'person', "an agent's words drawn as the person's would put them in their mouth");
    const [said] = chatItems([peer]);
    if (said?.kind !== 'said') throw new Error("a peer's words are said");
    assert.deepEqual(
      { who: said.who, by: said.by, yours: said.yours, markdown: said.markdown, text: said.text, links: said.links },
      { who: 'operator', by: 'peer', yours: false, markdown: false, text: 'Seen from the operator: the gate holds.', links: [] },
    );
    assert.notEqual(said.who, 'You');
    const events = [message('m:1:a', 1, 'agent', 'One.'), peer];
    assert.equal(newFrom(events, 1), 'm:1:a', "a peer's words are never counted among hers unread");
    assert.equal(readableFrom(events), 'm:1:a', 'and the read mark is never posted through them');
  });
  test('her adapter maps her events onto the one shape the family draws: each kind, in the order they came, with what it carries', () => {
    const items = chatItems([
      call('t:1:a', 2, 'done', 'Read the inbox'),
      call('t:1:b', 136, 'waits', 'Waits for your approval'),
      message('m:1:c', 140, 'agent', 'Two gates: [the run](/runs/r-1) and [the card](/inbox/c-2).'),
      message('p:1:d', 141, 'person', 'Land the first.'),
      message('k:1:e', 142, 'keeper', 'She was told what you wrote.'),
      { kind: 'session', id: 's:1:f', at: at(143), attempt: 4 },
      asked('question', [EXPLAINED]),
    ]);
    assert.deepEqual(
      items.map((item) => [item.kind, item.id]),
      [
        ['work', 't:1:a'],
        ['said', 'm:1:c'],
        ['said', 'p:1:d'],
        ['note', 'k:1:e'],
        ['note', 's:1:f'],
        ['own', 'q:question'],
      ],
      'the ids her events carry, in the order they came',
    );
    const work = items[0];
    if (work.kind !== 'work') throw new Error('her consecutive calls are one turn');
    assert.deepEqual(
      work.lines.map((line) => [line.id, line.tool, line.sentence, line.state]),
      [
        ['t:1:a', 'Read', 'Read the inbox', 'done'],
        ['t:1:b', 'Read', 'Waits for your approval', 'waits'],
      ],
    );
    assert.equal(work.running, true, 'a turn whose line waits on a person is still at work');
    assert.equal(work.ms, 134_000);
    assert.equal(
      work.lines.every((line) => line.input === undefined && line.result === undefined),
      true,
      'her calls open on nothing',
    );

    const hers = items[1];
    if (hers.kind !== 'said') throw new Error('her words are said');
    assert.deepEqual(
      { who: hers.who, yours: hers.yours, markdown: hers.markdown, text: hers.text },
      { who: 'Nemia', yours: false, markdown: true, text: 'Two gates: the run and the card.' },
      'her links are taken out of the sentence, which reads plain',
    );
    assert.deepEqual(hers.links, [
      { words: 'the run', href: '/runs/r-1' },
      { words: 'the card', href: '/inbox/c-2' },
    ]);

    const theirs = items[2];
    if (theirs.kind !== 'said') throw new Error("the person's words are said");
    assert.deepEqual(
      { who: theirs.who, yours: theirs.yours, markdown: theirs.markdown, text: theirs.text, links: theirs.links },
      {
        who: 'You',
        yours: true,
        markdown: false,
        text: 'Land the first.',
        links: [],
      },
    );

    assert.deepEqual(
      items.slice(3, 5).map((item) => (item.kind === 'note' ? [item.what, item.words] : null)),
      [
        ['keeper', 'She was told what you wrote.'],
        ['session', 'A session of hers began — her 4'],
      ],
      "the keeper's framing and the rule between two of her sessions are quiet lines",
    );

    const own = items[5];
    if (own.kind !== 'own') throw new Error('an ask of hers is her own to draw');
    assert.equal(own.own.kind, 'question', 'carrying the event, which her talk draws itself');
    assert.equal(own.own.questions[0], EXPLAINED);

    assert.deepEqual(chatItems([]), [], 'nothing said is nothing drawn');
  });
});

describe('broughtOf and chatItems: a step her words link to is brought, drawn under her words as its own item', () => {
  test('a link to a step of a run names the run and the step, and every other address names none', () => {
    const rows: Array<[string, { run: string; step: string } | undefined]> = [
      ['/runs/r-1?step=design', { run: 'r-1', step: 'design' }],
      ['/runs/r-1?step=plan%2Fv2', { run: 'r-1', step: 'plan/v2' }],
      ['/runs/r%201?step=design', { run: 'r 1', step: 'design' }],
      ['/runs/r-1', undefined],
      ['/runs/r-1?step=', undefined],
      ['/runs?step=x', undefined],
      ['/runs/?step=x', undefined],
      ['/runs/r-1/steps/design', undefined],
      ['/runs/a/b?step=x', undefined],
      ['/inbox/c?step=x', undefined],
      ['/runs/r-1?step=%E0%A4%A', undefined],
      ['https://example.test/runs/r-1?step=design', undefined],
    ];
    for (const [href, named] of rows) assert.deepEqual(broughtOf(href), named, href);
  });
  test('her message brings each step it links once, after her words and in her order; a person who writes the same brings none', () => {
    const items = chatItems([
      message(
        'm:1:a',
        1,
        'agent',
        'Two wait. [design of r-1](/runs/r-1?step=design), [review of r-2](/runs/r-2?step=review), [design again](/runs/r-1?step=design), [the run](/runs/r-3).',
      ),
      message('p:1:b', 2, 'person', 'See [design of r-1](/runs/r-1?step=design).'),
    ]);
    assert.deepEqual(
      items.map((item) => [item.kind, item.id]),
      [
        ['said', 'm:1:a'],
        ['own', 'm:1:a:brought:r-1/design'],
        ['own', 'm:1:a:brought:r-2/review'],
        ['said', 'p:1:b'],
      ],
    );
    const own = items[1];
    if (own.kind !== 'own') throw new Error('a brought step is her own item');
    assert.deepEqual(own.own, { kind: 'brought', run: 'r-1', step: 'design' });
    const said = items[0];
    if (said.kind !== 'said') throw new Error('her words are said');
    assert.deepEqual(
      said.links.map((link) => link.href),
      ['/runs/r-1?step=design', '/runs/r-2?step=review', '/runs/r-1?step=design', '/runs/r-3'],
      'every link stays a button beside what it brings',
    );
  });
  test('her message brings each proposal it links once, beside the steps, in her order; a person who writes the same brings none', () => {
    const items = chatItems([
      message(
        'm:2:a',
        1,
        'agent',
        'I proposed [the hire](/factories/acme/proposals/nemia-ab12c) for [design of r-1](/runs/r-1?step=design); [again](/factories/acme/proposals/nemia-ab12c).',
      ),
      message('p:2:b', 2, 'person', 'Is [the hire](/factories/acme/proposals/nemia-ab12c) right?'),
    ]);
    assert.deepEqual(
      items.map((item) => [item.kind, item.id]),
      [
        ['said', 'm:2:a'],
        ['own', 'm:2:a:brought-proposal:acme/nemia-ab12c'],
        ['own', 'm:2:a:brought:r-1/design'],
        ['said', 'p:2:b'],
      ],
    );
    const own = items[1];
    if (own.kind !== 'own') throw new Error('a brought proposal is her own item');
    assert.deepEqual(own.own, { kind: 'brought-proposal', factory: 'acme', name: 'nemia-ab12c' });
  });
});

describe('reading her chat: one stream opened after the first read, from its cursor, and a read made again that fails is the end', () => {
  let reading!: (typeof import('../src/lib/useNemiaChat.ts'))['reading'];
  let sourceBefore!: unknown;
  let state!: ChatFollowed;
  beforeAll(async () => {
    const t = teardowns();
    ({ reading } = await import('../src/lib/useNemiaChat.ts'));
    sourceBefore = (globalThis as { EventSource?: unknown }).EventSource;
    Object.assign(globalThis, {
      EventSource: class extends Stream {
        constructor(url: string) {
          super();
          streams.push(this);
          urls.push(url);
        }
      },
    });
    t.onTestFinished(() => {
      Object.assign(globalThis, { EventSource: sourceBefore });
    });
    state = unreadChat(true);
    return t.end;
  });
  const streams: Stream[] = [];
  const urls: string[] = [];
  const setState = (next: ChatFollowed | ((s: ChatFollowed) => ChatFollowed)) => {
    state = typeof next === 'function' ? next(state) : next;
  };
  const until = async (done: () => boolean) => {
    for (let i = 0; i < 200 && !done(); i++) await new Promise((r) => setImmediate(r));
    assert.ok(done(), 'the read answers');
  };
  const told = story(test);
  let open = () => {};
  told.test('the first read answered, one stream is opened from its cursor, whoever reads her', async () => {
    apiAnswers(
      async () =>
        new Response(JSON.stringify({ events: [], before: null, cursor: 'c:1', presence: up }), {
          status: 200,
          headers: { 'content-type': 'application/json' },
        }),
    );
    open = reading({ setState, tryAgain: () => {}, onRead: () => {} });
    await until(() => state.live);
    for (let i = 0; i < 20; i++) await new Promise((r) => setImmediate(r));
    assert.deepEqual(urls, ['/api/nemia/chat/stream?after=c%3A1'], 'one stream, from the cursor the read answered, and no beat of reads');
  });
  told.test('the stream says the api reads her again', () => {
    streams[0]?.send('unreadable', { error: 'Her chat is unreadable.', retrying: true });
    assert.equal(state.retrying, 'Her chat is unreadable.');
  });
  told.test('a read made again that fails is the end, and leaves no retrying notice beside its error', async () => {
    open();
    assert.equal(streams[0]?.readyState, 2, 'what stops the reading closes its stream');
    apiAnswers(async () => {
      throw new TypeError('fetch failed');
    });
    const closed = reading({ setState, tryAgain: () => {}, onRead: () => {} });
    await until(() => state.error !== null);
    closed();
    assert.deepEqual([state.live, state.retrying, streams.length], [false, null, 1]);
  });
});

describe('NemiaChatProvider: one holder of her chat for the frame, read by every consumer under it, and refused outside one', () => {
  let createElement!: (typeof import('react'))['createElement'];
  let renderToStaticMarkup!: (element: import('react').ReactNode, options?: import('react-dom/server').ServerOptions) => string;
  let NemiaChatProvider!: (typeof import('../src/lib/useNemiaChat.ts'))['NemiaChatProvider'];
  let useNemiaChat!: () => import('../src/lib/useNemiaChat.ts').NemiaChat;
  beforeAll(async () => {
    await import('./tsx.ts');
    ({ createElement } = await import('react'));
    ({ renderToStaticMarkup } = await import('react-dom/server'));
    ({ NemiaChatProvider, useNemiaChat } = await import('../src/lib/useNemiaChat.ts'));
  });
  type Held = ReturnType<typeof useNemiaChat>;
  test('the dock and the chat page under one provider read the same chat', () => {
    const seen: Held[] = [];
    const Consumer = () => {
      seen.push(useNemiaChat());
      return null;
    };
    renderToStaticMarkup(createElement(NemiaChatProvider, null, createElement(Consumer), createElement(Consumer)));
    assert.equal(seen.length, 2);
    assert.equal(seen[0], seen[1], 'one holder, so one reader and one stream, serves both');
  });
  test('a consumer with no provider over it is refused', () => {
    const Consumer = () => {
      useNemiaChat();
      return null;
    };
    assert.throws(() => renderToStaticMarkup(createElement(Consumer)), Error);
  });
});
