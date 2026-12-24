/**
 * A question of Nemia's in her chat, and the parts her three drawings share: who asked and when with the tag that says what it is
 * (`AskHead`), her words with the links they carry (`AskWords`), one choice as the canvas's option row (`AskOption`), and the line
 * that says what the person chose once they have (`AskChose`). `ChatAsk` itself is the canvas's board 7: one question whose choices
 * explain themselves, drawn as a radio form — checkboxes in the same fieldset where the question takes several — with the Answer
 * button off until it is answered, and a plain link where her words carry one. The question itself is her words over the fieldset
 * (`AskEvent.text` is the first question's own), so the fieldset names its header alone and never says the question twice.
 * A permission — a call of hers that would prompt — is this same form, what the SDK handed over drawn over its fieldset
 * (`PermissionFactsOf`), and `Deny` picked first where the SDK leans to no.
 *
 * Her one-question ask whose choices need no explanation is `ChatActions` (boards 5 and 6), and several questions take
 * `ChatAskMany` (board 7b); `drawnAsk` says which of the three an ask takes.
 */
import { useState } from 'react';
import { CheckIcon } from 'lucide-react';
import { Body, Checkbox, Radio, RadioGroup } from '@/components/ui/ds';
import { CutBubble, CutTag, TEXT_LINK, Pending, PendingButton } from '@/components/look';
import { container } from '@/lib/meaning';
import { askAnswered, askState, linksOf, type ChatAsk as Ask } from '@/lib/chatFollowing';
import type { ChatAnswering } from '@/lib/useNemiaChat';
import { Refusal } from '@/components/gate/Ask';
import type { AskPick, AskQuestion, PermissionFacts } from '@/lib/api/chat';
import { timeOfDay } from '@/lib/timeOfDay';
import { ASKING } from '@/lib/words';
import { Markdown } from '../../markdown/Markdown';

/**
 * One option row, the canvas's `opt`, laid over the kit's radio or checkbox: the kit's mark in the first column, the option's words in
 * the second, a hairline box that becomes the tonal container once it is the choice.
 */
export const OPTION =
  'grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-2.5 gap-y-1 px-3 py-2.5 cursor-pointer ring-1 ring-outline-variant ring-inset data-selected:bg-secondary-container data-selected:text-on-secondary-container data-selected:ring-0';

/**
 * What the tag over an ask says, by what it is and where it stands (`askState`): a permission asks to run a call of hers, and a cut ask
 * is closed, which `title` explains on hover.
 *
 * @param ask the ask the tag stands over
 */
export const askTag = (ask: Ask) => {
  const state = askState(ask);
  return (
    state === 'answered'
      ? { words: ask.kind === 'proposal' ? 'Proposed' : 'Answered', hue: 'grey' }
      : state === 'cut'
        ? { words: 'Closed', hue: 'grey', title: 'She stopped waiting. Write to her if it matters.' }
        : ask.kind === 'proposal'
          ? { words: 'Proposes', hue: 'yours' }
          : { words: ask.kind === 'permission' ? 'Asks to run' : ASKING, hue: 'yours' }
  ) satisfies { words: string; hue: 'yours' | 'grey'; title?: string };
};

/**
 * What the SDK handed over with a call of hers that would prompt, drawn as it came and never rebuilt from the call's input: why it is
 * asked (`description`), why it prompts (`decisionReason`), the path it reaches outside her folder (`blockedPath`), and a Bash call's
 * command as typed, in mono with its spaces kept. A fact the SDK did not hand over is not drawn.
 */
function PermissionFactsOf({ facts }: { facts: PermissionFacts }) {
  const lines = [
    { mark: 'description', words: facts.description },
    { mark: 'reason', words: facts.decisionReason },
    { mark: 'path', words: facts.blockedPath },
  ].filter((line): line is { mark: string; words: string } => line.words !== undefined && line.words !== '');
  return (
    <>
      {lines.map((line) => (
        <p
          key={line.mark}
          data-chat-permission={line.mark}
          className={`m-0 text-body-small text-on-surface-variant ${line.mark === 'path' ? 'font-mono break-all' : ''}`}
        >
          {line.words}
        </p>
      ))}
      {facts.command !== undefined && facts.command !== '' && (
        <pre
          data-chat-permission="command"
          className="m-0 bg-surface-container px-3 py-2 font-mono text-body-small whitespace-pre-wrap break-all text-on-surface"
        >
          {facts.command}
        </pre>
      )}
    </>
  );
}

/** The label of a permission's refusal, as the runtime offers it. */
const DENY = 'Deny';

/** What the form picks before the person does: `Deny` where a permission's SDK leans to no and offers it, nothing otherwise. */
const firstPick = (ask: Ask, question: AskQuestion | undefined) => ({
  question: question?.question ?? '',
  labels:
    ask.kind === 'permission' && ask.permission.defaultToNo && question?.options.some((option) => option.label === DENY) ? [DENY] : [],
});

/** Who asked and when, with the tag that says what it is. */
export function AskHead({ ask }: { ask: Ask }) {
  const tag = askTag(ask);
  return (
    <div className="flex items-center gap-2">
      <span className="text-label-small text-on-surface-variant uppercase">{`Nemia · ${timeOfDay(new Date(ask.at))}`}</span>
      <CutTag>
        <span
          data-chat-tag={tag.words.toLowerCase()}
          title={'title' in tag ? tag.title : undefined}
          className={`inline-flex items-center px-2 py-0.5 text-label-small uppercase ${container[tag.hue]}`}
        >
          {tag.words}
        </span>
      </CutTag>
    </div>
  );
}

/** Her words over the ask, in her own bubble, the links in them left for the row under it (`linksOf`). */
export function AskWords({ text }: { text: string }) {
  return (
    <CutBubble data-chat-bubble="agent">
      <Markdown>{text}</Markdown>
    </CutBubble>
  );
}

/** Each link her words carry, as a plain link beside the ask's own controls. */
function AskLinks({ text }: { text: string }) {
  const { links } = linksOf(text);
  return links.map((link) => (
    <a key={`${link.href} ${link.words}`} href={link.href} className={`text-label-large ${TEXT_LINK}`}>
      {link.words}
    </a>
  ));
}

/**
 * One choice's words, beside the kit's mark: its number where the drawing numbers them, its label, the Recommended tag her words marked
 * it with, and why.
 */
export function AskOption({ n, label, why, recommended }: { n?: number; label: string; why?: string; recommended: boolean }) {
  return (
    <>
      <span className="col-start-2 text-title-small font-title-small">
        {n !== undefined && <span className="mr-1.5 font-mono text-on-surface-variant">{`${n}.`}</span>}
        {label}
        {recommended && (
          <span data-chat-recommended className="ml-2 inline-flex items-center border border-current px-1.5 text-label-small uppercase">
            Recommended
          </span>
        )}
      </span>
      {why !== undefined && why !== '' && <span className="col-start-2 text-body-small">{why}</span>}
    </>
  );
}

/** The line that says what the person chose, once they have: a check, their answers, and when they said so. */
export function AskChose({ ask }: { ask: Ask }) {
  if (ask.chose === undefined) return null;
  const chose = Object.values(ask.chose).join(' · ');
  return (
    <span data-chat-chose className="inline-flex items-center gap-1.5 text-label-small text-on-surface-variant uppercase">
      <CheckIcon aria-hidden="true" className="size-3.5" />
      {`You chose: ${chose}${ask.choseAt === undefined ? '' : ` · ${timeOfDay(new Date(ask.choseAt))}`}`}
    </span>
  );
}

/** The words the person answered the ask with in the composer, while they are out: where the line of what they chose will stand. */
function AskAnswering({ answering }: { answering: ChatAnswering }) {
  const words = answering.picks[0]?.words;
  if (words === undefined || answering.write.kind !== 'out') return null;
  return (
    <div data-chat-answering role="status" className="flex min-w-0 items-start gap-2 text-on-surface-variant">
      <Pending size={16} />
      <Body size="small" component="span" className="min-w-0 break-words">
        Sending: {words}
      </Body>
    </div>
  );
}

/** The one question's options as rows, several of them where it takes several: a checkbox each, a radio each otherwise. */
function Options({ question, pick, onPick }: { question: AskQuestion; pick: AskPick; onPick: (pick: AskPick) => void }) {
  const chosen = pick.labels ?? [];
  if (!question.multiSelect)
    return (
      <RadioGroup
        aria-label={question.question}
        value={chosen[0] ?? null}
        onChange={(label) => onPick({ question: question.question, labels: [label] })}
        className="gap-2"
      >
        {question.options.map((option) => (
          <Radio key={option.label} value={option.label} data-chat-option={option.label} className={OPTION}>
            <AskOption label={option.label} why={option.description} recommended={option.recommended} />
          </Radio>
        ))}
      </RadioGroup>
    );
  return (
    <div role="group" aria-label={question.question} className="flex flex-col gap-2">
      {question.options.map((option) => (
        <Checkbox
          key={option.label}
          data-chat-option={option.label}
          isSelected={chosen.includes(option.label)}
          onChange={(on) =>
            onPick({
              question: question.question,
              labels: on ? [...chosen, option.label] : chosen.filter((label) => label !== option.label),
            })
          }
          className={OPTION}
        >
          <AskOption label={option.label} why={option.description} recommended={option.recommended} />
        </Checkbox>
      ))}
    </div>
  );
}

/**
 * Board 7: her one question with its choices explained, answered from the chat. The Answer button is off until a choice is made, and
 * the whole ask is drawn as her answered record — the choice on its line — once the person has answered it.
 */
export function ChatAsk({
  ask,
  answering,
  onAnswer,
}: {
  ask: Ask;
  answering?: ChatAnswering;
  onAnswer: (id: string, picks: readonly AskPick[]) => void;
}) {
  const question = ask.questions[0];
  const [pick, setPick] = useState<AskPick>(() => firstPick(ask, question));
  const open = askState(ask) === 'open';
  const out = answering?.write.kind === 'out';
  return (
    <div data-chat-ask="form" className="flex flex-col gap-2.5">
      <AskHead ask={ask} />
      <AskWords text={ask.text} />
      {question !== undefined && open && (
        <>
          {ask.kind === 'permission' && <PermissionFactsOf facts={ask.permission} />}
          <fieldset className="m-0 flex flex-col gap-2 border-0 p-0">
            <legend className="pb-2 text-label-small text-on-surface-variant uppercase">{`1 of 1 · ${question.header}`}</legend>
            <Options question={question} pick={pick} onPick={setPick} />
          </fieldset>
          <div className="flex flex-wrap items-center gap-2">
            <PendingButton
              pending={out}
              data-chat-answer
              variant="outlined"
              size="xsmall"
              isDisabled={!askAnswered(pick)}
              onPress={() => onAnswer(ask.call, [pick])}
            >
              Answer
            </PendingButton>
            <AskLinks text={ask.text} />
          </div>
          {answering !== undefined && <AskAnswering answering={answering} />}
          {answering?.write.kind === 'refused' && <Refusal error={answering.write.error} not="Not answered" />}
        </>
      )}
      <AskChose ask={ask} />
    </div>
  );
}
