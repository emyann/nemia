/**
 * The files a gate shows and asks nothing about, which land not accepted: pictures one at a time in the look's frame, whose strip has an
 * arrow to each side where it runs past its room, and every other file by its name. Where the viewer answers, each may be declined, with
 * words; none may be accepted. Nothing is sent from here: the gate's press sends each no with its other answers.
 *
 * What moves comes from a press: the words of a decline unfold where its button stands.
 */
'use client';

import { useContext, useEffect, useRef, useState, type ReactNode } from 'react';
import { framedOf } from '../facts/filesShown.ts';
import { answersStanding, draftOf, owedFiles, type FileAnswers, type FileDraft, type OwedFiles } from '../facts/gateOwed.ts';
import type { Opens } from '../facts/opens.ts';
import { Body, Button, Disclosure, DisclosurePanel, Label } from '../ds/index.ts';
import { Declining } from './Declining.tsx';
import { FilesFrame } from './FilesFrame.tsx';
import { HeadingUnder } from './headingUnder.ts';
import { Markdown } from './Markdown.tsx';
import { OpenWide } from './OpenWide.tsx';
import { OwedRow } from './OwedRow.tsx';

/** A file a gate shows as not accepted. */
type Shown = NonNullable<OwedFiles['unasked']>[number];

/** One file's no: the words given, those being written, and what hears each, null for a no taken back or a box left. */
type Refusing = {
  path: string;
  draft: FileDraft | undefined;
  words: string | undefined;
  onWords: (words: string | null) => void;
  onSay: (words: string | null) => void;
};

/** Decline for one file, its words in place of the button once pressed, and what was said once given. The focus stays where it is used. */
function Refuse({ path, draft, words, onWords, onSay }: Refusing) {
  const root = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  const open = words !== undefined;
  const said = draft !== undefined;
  useEffect(() => {
    if (pressed.current) root.current?.querySelector<HTMLElement>(open ? 'textarea' : 'button')?.focus();
    pressed.current = false;
  }, [open, said]);
  const press = (act: () => void) => () => {
    pressed.current = true;
    act();
  };
  return (
    <div ref={root} data-unasked-answer={path} className="min-w-0">
      {draft && !open && (
        <div className="flex flex-wrap items-baseline gap-2">
          <Body size="medium" component="span" className="font-medium">
            Declined
          </Body>
          <Body size="small" component="p" data-declined-words className="min-w-0 break-words whitespace-pre-wrap">
            {draft.words}
          </Body>
          <Button variant="outlined" size="xsmall" onPress={press(() => onWords(draft.words))}>
            Edit
          </Button>
          <Button variant="outlined" size="xsmall" onPress={press(() => onSay(null))}>
            Undo
          </Button>
        </div>
      )}
      {!draft && !open && (
        <Button variant="outlined" size="xsmall" aria-label={`Decline ${path}`} onPress={press(() => onWords(''))}>
          Decline
        </Button>
      )}
      <Disclosure isExpanded={open} onExpandedChange={(next) => !next && onWords(null)} data-fold="decline">
        <DisclosurePanel isUnstyled>
          {open && (
            <Declining
              path={path}
              words={words}
              onWords={onWords}
              onSay={press(() => onSay(words))}
              onCancel={press(() => onWords(null))}
            />
          )}
        </DisclosurePanel>
      </Disclosure>
    </div>
  );
}

/** What was said of each file, and what writes it, at the content it is shown at. */
const refusalsOf = (files: readonly Shown[], answers: FileAnswers, onAnswers: (answers: FileAnswers) => void) => (path: string) => {
  const file = files.find((one) => one.path === path);
  const others = (all: readonly FileDraft[]) => all.filter((one) => one.path !== path);
  const no = (words: string | null) =>
    file === undefined || words === null ? [] : [{ path, content: file.content, answer: 'decline' as const, words }];
  return {
    path,
    draft: file && draftOf(file, answers.drafts),
    words: file && draftOf(file, answers.writing)?.words,
    onWords: (words: string | null) => onAnswers({ drafts: answers.drafts, writing: [...others(answers.writing), ...no(words)] }),
    onSay: (words: string | null) => onAnswers({ drafts: [...others(answers.drafts), ...no(words)], writing: others(answers.writing) }),
  } satisfies Refusing;
};

/**
 * The files, under their heading. Nothing where there are none.
 * @param props.files The files, as the gate serves them.
 * @param props.more How many more there are than it serves.
 * @param props.answers What the person said so far, of these files and of those asked about.
 * @param props.onAnswers Hears each answer; null where the viewer gives none.
 * @param props.opens Where a file opens wide, by its path; null where nothing opens one.
 * @param props.children What is said of them, under the heading.
 */
export function Unasked({
  files,
  more,
  answers,
  onAnswers,
  opens,
  children,
}: {
  files: readonly Shown[];
  more: number;
  answers: FileAnswers;
  onAnswers: ((answers: FileAnswers) => void) | null;
  opens: ((path: string) => Opens) | null;
  children?: ReactNode;
}) {
  const level = useContext(HeadingUnder);
  const [picked, setPicked] = useState<string | null>(null);
  if (files.length === 0) return null;
  const { framed, chips } = framedOf(owedFiles(files), 'viewer', false);
  const standing = answersStanding(answers);
  const marked = framed.map((file) =>
    standing.some((one) => one.path === file.id && one.answer === 'decline') ? { ...file, answered: 'declined' as const } : file,
  );
  const shown = marked.find((file) => file.id === picked) ?? marked[0];
  const refusal = onAnswers && refusalsOf(files, answers, onAnswers);
  const answerOf = (path: string) => refusal && <Refuse key={path} {...refusal(path)} />;
  return (
    <section aria-label="Unaccepted" data-unasked className="flex min-w-0 flex-col gap-4 not-first:mt-5">
      <div className="space-y-1">
        <div className="flex flex-wrap items-baseline gap-x-3">
          <Label size="medium" component={level} colorRole="on-surface-variant" className="uppercase">
            Unaccepted
          </Label>
          <Body size="small" component="span" colorRole="on-surface-variant">
            {files.length + more}
          </Body>
        </div>
        {children && (
          <Body size="small" component="div" colorRole="on-surface-variant" className="min-w-0 break-words">
            {children}
          </Body>
        )}
      </div>
      {shown && (
        <FilesFrame
          label="Unaccepted files"
          files={marked}
          shown={shown.id}
          onShow={setPicked}
          read={null}
          markdown={(source) => <Markdown>{source}</Markdown>}
          others={[]}
          action={opens && <OpenWide id={shown.id} link={opens(shown.id)} />}
        />
      )}
      {shown && answerOf(shown.id)}
      {chips.length > 0 && (
        <ul className="flex flex-col gap-4">
          {chips.map((file) => (
            <OwedRow key={file.path} file={file}>
              {answerOf(file.path)}
            </OwedRow>
          ))}
        </ul>
      )}
      {more > 0 && (
        <Body size="small" component="p" colorRole="on-surface-variant" data-unasked-more>
          and {more} more
        </Body>
      )}
    </section>
  );
}
