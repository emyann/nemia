/**
 * The questions a step asks (`StepCloseout.questions`, decoded by agent-orchestrator's question/question.ts), drawn by one part before, at
 * and after its gate: each question its title, its body and its options, each a tile with its letter, its label and what it means, the
 * asker's pick marked. What it draws turns on its context alone. Where the viewer may answer, the tiles are pressed, radio tiles where a
 * question takes one answer and check tiles where it takes several, and each question offers the two ways out the board supplies, as the
 * Agent SDK's question tool supplies "Other" itself, and a box for the person's words. Once settled, the tiles chosen are framed and said
 * so, with the words given, who answered, when and with what note; an approval from before answers were kept shows its words alone.
 * Anywhere else the options are read, with no control.
 *
 * A press writes the context's draft and sends nothing. What moves is the tile pressed and the one it leaves, once, from the press; a
 * question read is drawn at once.
 */
'use client';

import { useEffect, useId, useRef, useState } from 'react';
import { actorWords, optionLetter } from 'objects';
import type { Question } from '../facts/closeoutParts.ts';
import type { Frozen } from '../facts/frozen.ts';
import { SERIES } from '../facts/partWords.ts';
import {
  chosenDraft,
  entryOf,
  recommendedOf,
  wayDraft,
  wordsDraft,
  type Draft,
  type WayOut,
} from '../facts/question-draft/questionDraft.ts';
import { questionSaidOf } from '../facts/question-draft/questionSaid.ts';
import type { ViewApproval, ViewContext } from '../facts/viewContext.ts';
import { Body, Button, Checkbox, Radio, TextField, Title } from '../ds/index.ts';
import { CheckTile, CheckTileGroup } from './CheckTile.tsx';
import { RadioTile, RadioTileGroup } from './RadioTile.tsx';
import { StillTile } from './StillTile.tsx';
import { Decision } from './Decision.tsx';
import { Instant } from './Instant.tsx';
import { Markdown } from './Markdown.tsx';

/** The value a way out's tile holds in its question's group; an option's is `option:<its place>`, so no label an agent wrote meets it. */
const WAY_VALUE: Record<WayOut, string> = { else: 'way:else', none: 'way:none' };

/** The two ways out, in the order every question offers them. */
const WAYS = ['else', 'none'] as const;

/** What a question shows as answered: its choices, its words and its way out. */
type Said = ReturnType<typeof questionSaidOf>;

/** The options of `q` as tiles: each its value in the group, its label, what its tile says, and whether it is its asker's pick. */
const tilesOf = (q: Frozen<Question>) =>
  q.options.map((o, i) => ({
    value: `option:${i}`,
    label: o.label,
    pick: recommendedOf(q).includes(o.label),
    tile: { title: o.label, description: o.meaning, letter: optionLetter(i) },
  }));

/** The two ways out under a question's tiles, each the kit's own `Way`: small and with no letter, since neither is an answer it offers. */
const QuietWays = ({ Way }: { Way: typeof Radio | typeof Checkbox }) => (
  <div className="flex flex-wrap gap-x-6">
    {WAYS.map((way) => (
      <Way key={way} value={WAY_VALUE[way]} data-way={way}>
        {SERIES.ways[way]}
      </Way>
    ))}
  </div>
);

/** The options of one question pressed, stacked, and under them the two ways out. */
function PressedTiles({ q, said, draft, onDraft }: { q: Frozen<Question>; said: Said; draft: Draft; onDraft: (next: Draft) => void }) {
  const tiles = tilesOf(q);
  const { chose, way } = said;
  const press = (value: string, on: boolean) => {
    const out = WAYS.find((one) => WAY_VALUE[one] === value);
    const label = tiles.find((one) => one.value === value)?.label;
    if (out !== undefined) onDraft(wayDraft(draft, q, out, on));
    else if (label !== undefined) onDraft(chosenDraft(draft, q, label, on));
  };
  const wordsOf = ({ label, pick, tile }: (typeof tiles)[number]) => ({
    ...tile,
    note: pick ? SERIES.pick : undefined,
    'data-option': label,
  });
  if (!q.multiple) {
    return (
      <RadioTileGroup
        aria-label={q.title}
        layout="column"
        value={way ? WAY_VALUE[way] : (tiles.find((o) => o.label === chose[0])?.value ?? null)}
        onChange={(value) => press(value, true)}
      >
        {tiles.map((o) => (
          <RadioTile key={o.value} value={o.value} {...wordsOf(o)} />
        ))}
        <QuietWays Way={Radio} />
      </RadioTileGroup>
    );
  }
  const value = [...tiles.filter((o) => chose.includes(o.label)).map((o) => o.value), ...(way ? [WAY_VALUE[way]] : [])];
  return (
    <CheckTileGroup
      aria-label={q.title}
      layout="column"
      value={value}
      onChange={(next) => {
        const added = next.find((one) => !value.includes(one));
        const changed = added ?? value.find((one) => !next.includes(one));
        if (changed !== undefined) press(changed, added !== undefined);
      }}
    >
      {tiles.map((o) => (
        <CheckTile key={o.value} value={o.value} {...wordsOf(o)} />
      ))}
      <QuietWays Way={Checkbox} />
    </CheckTileGroup>
  );
}

/**
 * The person's words on one question: a box under a way out taken, or beside a choice once asked for by `Add your words`; else only the
 * offer to add them.
 */
function OwnWords({ q, said, draft, onDraft }: { q: Frozen<Question>; said: Said; draft: Draft; onDraft: (next: Draft) => void }) {
  const { own, way } = said;
  const [asked, setAsked] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => {
    if (asked) box.current?.querySelector('textarea')?.focus();
  }, [asked]);
  if (!way && !asked && own === '') {
    return (
      <Button variant="outlined" data-add-words onPress={() => setAsked(true)}>
        {SERIES.addWords}
      </Button>
    );
  }
  const hint = way ? SERIES.wayWords[way] : SERIES.beside;
  return (
    <div ref={box}>
      <TextField
        aria-label={SERIES.words(q.title)}
        data-own
        multiline
        value={own}
        onChange={(words) => onDraft(wordsDraft(draft, q, words))}
        supportingText={hint}
      />
    </div>
  );
}

/** The options of one question read, those chosen framed and said so, then the way out taken and the words given. */
function ReadTiles({ q, said }: { q: Frozen<Question>; said: Said }) {
  return (
    <>
      <ul className="flex flex-col gap-3">
        {tilesOf(q).map(({ label, pick, tile }) => {
          const chosen = said.chose.includes(label);
          const note = [...(pick ? [SERIES.pick] : []), ...(chosen ? [SERIES.chosen] : [])].join(' · ');
          return (
            <li key={label} data-option={label} data-chosen={chosen || undefined}>
              <StillTile {...tile} note={note || undefined} chosen={chosen} checks={q.multiple} />
            </li>
          );
        })}
      </ul>
      {said.way !== null && (
        <Body size="medium" component="p" data-way-taken={said.way}>
          {SERIES.ways[said.way]} · {SERIES.chosen}
        </Body>
      )}
      {said.own !== '' && (
        <Body size="medium" component="p" data-own-said className="wrap-anywhere whitespace-pre-wrap">
          “{said.own}”
        </Body>
      )}
    </>
  );
}

/** A question's head: its number where it is one of several, its title, its body, and that it takes several where it does. */
function QuestionHead({ q, n, id }: { q: Frozen<Question>; n: number | null; id: string }) {
  return (
    <div className="space-y-1">
      <Title size="small" component="p" id={id} className="break-words text-on-surface">
        {n !== null && `${n}. `}
        {q.title}
      </Title>
      {q.body !== '' && <Markdown className="text-on-surface-variant">{q.body}</Markdown>}
      {q.multiple && (
        <Body size="small" component="p" data-takes="any" colorRole="on-surface-variant">
          {SERIES.takesAny}
        </Body>
      )}
    </div>
  );
}

/** Who gave the approval, whose decision, when, and the note beside their answers; the words alone on one from before answers were kept. */
function GivenLine({ given }: { given: ViewApproval }) {
  const { actor, answers, at, decided, message, note } = given;
  return (
    <div data-given className="space-y-1">
      <Body size="small" component="p" colorRole="on-surface-variant" className="wrap-anywhere whitespace-pre-wrap">
        {answers === undefined ? SERIES.approved : SERIES.answered}
        {actor && (
          <>
            {` by ${actorWords(actor)}, `}
            <Decision decided={decided} />
          </>
        )}
        , <Instant at={at} />
        {answers !== undefined && note !== undefined && SERIES.withNote(note)}
      </Body>
      {answers === undefined && message !== null && (
        <Body size="medium" component="p" data-given-words className="wrap-anywhere whitespace-pre-wrap">
          {message}
        </Body>
      )}
    </div>
  );
}

/**
 * A series of questions, in the order asked, numbered where there are several.
 * @param props.questions The questions, as the closeout parsed them.
 * @param props.field The field they are of; none where they are of several.
 * @param props.context How they stand, whether the viewer may answer, the answers in progress and those given.
 */
export function Questions({ questions, field, context }: { questions: readonly Frozen<Question>[]; field?: string; context: ViewContext }) {
  const base = useId();
  const { state, may, data, does } = context;
  const given = state === 'settled' ? data.given : null;
  return (
    <section data-questions={field ?? ''} data-questions-state={state} className="min-w-0 space-y-6">
      {questions.map((q, i) => {
        const recorded = given?.answers?.find((one) => one.question === q.title) ?? null;
        const said = questionSaidOf({ state, answer: may.answer }, entryOf(data.draft, q.title), recorded);
        const id = `${base}-${i}`;
        const head = <QuestionHead q={q} n={questions.length > 1 ? i + 1 : null} id={id} />;
        return does.answer === null ? (
          <div key={q.title} data-question={q.title} className="min-w-0 space-y-3">
            {head}
            <ReadTiles q={q} said={said} />
          </div>
        ) : (
          <fieldset key={q.title} aria-labelledby={id} data-question={q.title} className="min-w-0 space-y-3">
            {head}
            <PressedTiles q={q} said={said} draft={data.draft} onDraft={does.answer} />
            <OwnWords q={q} said={said} draft={data.draft} onDraft={does.answer} />
          </fieldset>
        );
      })}
      {given !== null && <GivenLine given={given} />}
    </section>
  );
}
