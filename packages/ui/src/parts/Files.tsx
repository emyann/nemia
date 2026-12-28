/**
 * The files of a step, looked at one at a time in the look's frame: those it handed on, or those its gate asks a yes for. A text is read by
 * what the surface lends, and is a link where it lends nothing; a file opens wide where the surface opens it. Under the files asked about
 * stands Accept or Decline for each where the viewer answers, the answer each got once it is given, or nothing. An answer goes on to the
 * next file left and leaves the focus where it was, so a person answers with one key; nothing is sent from here, and any answer can be
 * changed.
 *
 * What moves comes from a press: the words of a decline unfold. The pictures never do.
 */
'use client';

import { useEffect, useRef, useState, type ReactNode } from 'react';
import { bytesWord } from '../facts/bytesWord.ts';
import type { StepArtifact } from '../facts/closeoutParts.ts';
import { fileKey } from '../facts/fileKey.ts';
import { countsSaid, filesShown, type FileFacts, type FramedFile } from '../facts/filesShown.ts';
import {
  ANSWERED,
  answersStanding,
  draftOf,
  fileNext,
  owedFiles,
  type AnsweredFile,
  type FileAnswers,
  type FileDraft,
  type OwedFile,
} from '../facts/gateOwed.ts';
import { inATab } from '../facts/opens.ts';
import type { ViewContext } from '../facts/viewContext.ts';
import { Body, Button, Chip, Disclosure, DisclosurePanel, TextField } from '../ds/index.ts';
import { Actor } from './Actor.tsx';
import { Choice, ChoiceGroup } from './ChoiceGroup.tsx';
import { FileLabel } from './FileName.tsx';
import { FilesFrame, type OtherFile } from './FilesFrame.tsx';
import { Instant } from './Instant.tsx';
import { Markdown } from './Markdown.tsx';
import { OpenWide } from './OpenWide.tsx';

/**
 * How `files` are shown at `place`: those the frame takes and the rest, a text among the rest where nothing `reads` one.
 */
const framedOf = <F extends FileFacts>(files: readonly F[], place: 'panel' | 'viewer', reads: boolean) => {
  const { framed, chips, lines } = filesShown(files, place);
  if (reads) return { framed, chips, lines };
  const texts = framed.filter((file) => file.kind === 'text').map((file) => file.id);
  const links = files.filter((file) => texts.includes(fileKey(file))) as typeof chips;
  return { framed: framed.filter((file) => file.kind !== 'text'), chips: [...links, ...chips], lines };
};

/** The frame over the file shown, its text read by what the surface lends, its Open wide where the surface opens one. */
function Framed({
  context: { does, lends },
  of,
  shown,
  ...frame
}: {
  context: ViewContext;
  of: 'step' | 'gate';
  files: readonly FramedFile[];
  shown: FramedFile | undefined;
  onShow: (id: string) => void;
  onward?: string | undefined;
  others?: readonly OtherFile[];
  head?: ReactNode;
}) {
  const { FileText } = lends;
  const drawn = (read: Parameters<typeof FilesFrame>[0]['read']) => (
    <FilesFrame
      label={of === 'gate' ? 'Changed files' : undefined}
      others={[]}
      {...frame}
      shown={shown?.id ?? ''}
      read={read}
      markdown={(source) => <Markdown>{source}</Markdown>}
      action={shown && does.opens && <OpenWide id={shown.id} link={does.opens(of, shown.id)} />}
    />
  );
  return FileText === null ? drawn(null) : <FileText file={shown}>{drawn}</FileText>;
}

/** The files the api does not serve, a line each: its path, and when it went for one a prune removed. Nothing for none. */
export function Unserved({ files }: { files: readonly StepArtifact[] }) {
  if (files.length === 0) return null;
  return (
    <Body size="small" component="div">
      <ul className="flex flex-col gap-1">
        {files.map((file) => (
          <li key={fileKey(file)} data-artifact={'pruned' in file ? 'pruned' : 'path'} className="min-w-0 font-mono break-all">
            {'pruned' in file ? <span className="text-on-surface-variant">{fileKey(file)}</span> : fileKey(file)}
            {'pruned' in file && (
              <span className="font-sans text-on-surface-variant">
                {' '}
                — pruned <Instant at={file.prunedAt} />
              </span>
            )}
          </li>
        ))}
      </ul>
    </Body>
  );
}

/** The files the step handed on: a line that counts them, the frame, a chip for each it cannot show, and a line for each not served. */
function Handed({ context }: { context: ViewContext }) {
  const { data, does, lends } = context;
  const [picked, setPicked] = useState<string | null>(null);
  const { framed, chips, lines } = framedOf(data.files, 'panel', lends.FileText !== null);
  const counts = countsSaid(framed);
  return (
    <div data-artifacts className="flex min-w-0 flex-col gap-4">
      <Framed
        context={context}
        of="step"
        files={framed}
        shown={framed.find((file) => file.id === picked) ?? framed[0]}
        onShow={setPicked}
        others={chips.map((file) => ({
          name: file.name,
          size: bytesWord(file.size),
          link: file.kind === 'text' && does.opens ? does.opens('step', fileKey(file)) : inATab(file.url),
        }))}
        head={
          counts === null ? undefined : (
            <Body size="medium" component="span" colorRole="on-surface-variant" data-files-count>
              {counts}
            </Body>
          )
        }
      />
      <Unserved files={lines} />
    </div>
  );
}

/**
 * A file with no preview: a chip that opens it in a new tab, a word where it was added or removed, and what is said or asked of it.
 * @param props.path The file's path, from the root of the repository.
 * @param props.url Where it is read.
 * @param props.says The word of how the branch changed it; undefined for a modified one.
 * @param props.children What stands under it: its answers, or the answer it got.
 */
function OwedRow({ path, url, says, children }: { path: string; url: string; says: string | undefined; children: ReactNode }) {
  return (
    <li data-owed-row={path} title={path} className="flex min-w-0 flex-col gap-2">
      <div className="flex flex-wrap items-center gap-x-3 gap-y-1">
        <Chip href={url} target="_blank" rel="noreferrer" className="max-w-full" classNames={{ label: 'min-w-0' }}>
          <FileLabel name={path} />
        </Chip>
        {says !== undefined && (
          <Body size="small" component="span" colorRole="on-surface-variant">
            {says}
          </Body>
        )}
      </div>
      {children}
    </li>
  );
}

/** A person's yes or no. */
type Answer = FileDraft['answer'];

/** What is told of an answer given: the yes or the no, and the words of a no. */
type OnSay = (answer: Answer, words: string) => void;

/** The words of a no, in a box: Decline gives them, once there are some. */
function Declining({
  path,
  words,
  onWords,
  onSay,
  onCancel,
}: {
  path: string;
  words: string;
  onWords: (words: string) => void;
  onSay: () => void;
  onCancel: () => void;
}) {
  return (
    <form
      aria-label={`Decline ${path}`}
      className="space-y-3 pt-3"
      onSubmit={(event) => {
        event.preventDefault();
        if (words.trim()) onSay();
      }}
    >
      <TextField aria-label="What is wrong" multiline value={words} onChange={onWords} supportingText="Its next try is told it." />
      <div className="flex flex-wrap gap-2">
        <Button type="submit" variant="tonal" isDisabled={!words.trim()}>
          Decline
        </Button>
        <Button variant="outlined" onPress={onCancel}>
          Cancel
        </Button>
      </div>
    </form>
  );
}

/** One file's answers: what was said of it, the words of a no being written, and what hears each. */
type Answering = {
  path: string;
  place: string;
  draft: FileDraft | undefined;
  words: string | undefined;
  onWords: (words: string | null) => void;
  onSay: OnSay;
};

/**
 * Accept or Decline for one file, and the words of its no: written in place, and said under the choice once given. The box takes the
 * focus from the press that opens it, and not when its file is shown again.
 */
function FileAnswer({ path, place, draft, words, onWords, onSay }: Answering) {
  const root = useRef<HTMLDivElement>(null);
  const pressed = useRef(false);
  const open = words !== undefined;
  useEffect(() => {
    if (open && pressed.current) root.current?.querySelector('textarea')?.focus();
    pressed.current = false;
  }, [open]);
  const write = () => {
    pressed.current = !open;
    onWords(open ? null : draft?.answer === 'decline' ? draft.words : '');
  };
  return (
    <div ref={root} data-file-answer={place} className="min-w-0">
      <ChoiceGroup
        aria-label={`Answer for ${path}`}
        value={open ? null : (draft?.answer ?? null)}
        onChange={(answer: Answer) => (answer === 'decline' ? write() : onSay('accept', ''))}
      >
        <Choice id="accept" data-answer="accept">
          Accept
        </Choice>
        <Choice id="decline" data-answer="decline">
          Decline
        </Choice>
      </ChoiceGroup>
      {draft?.answer === 'decline' && !open && (
        <div className="flex flex-wrap items-baseline gap-x-2 pt-2">
          <Body size="small" component="p" data-declined-words className="min-w-0 break-words whitespace-pre-wrap">
            {draft.words}
          </Body>
          <Button variant="outlined" size="xsmall" onPress={write}>
            Edit
          </Button>
        </div>
      )}
      <Disclosure isExpanded={open} onExpandedChange={(next) => !next && onWords(null)} data-fold="decline">
        <DisclosurePanel isUnstyled>
          {open && (
            <Declining
              path={path}
              words={words}
              onWords={onWords}
              onSay={() => onSay('decline', words)}
              onCancel={() => {
                onWords(null);
                root.current?.querySelector<HTMLElement>('[data-answer="decline"]')?.focus();
              }}
            />
          )}
        </DisclosurePanel>
      </Disclosure>
    </div>
  );
}

/** The files judged, what was said of each, what hears it, and whether a text is read here. */
type Judged = {
  items: readonly OwedFile[];
  answers: FileAnswers;
  onAnswers: ((answers: FileAnswers) => void) | null;
  reads: boolean;
};

/** The place of the answers of the file the frame shows, among those of the rows, each at its path. */
const IN_FRAME = 'frame';
const rowOf = (path: string) => `row:${path}`;

/** The files in the order they are drawn, the one the frame shows, and what an answer does: it goes on to the next one left. */
function useJudging({ items, answers, onAnswers, reads }: Judged) {
  const section = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const { drafts, writing } = answers;
  const standing = answersStanding(answers);
  const said = (path: string, among: readonly FileDraft[] = standing) => {
    const file = items.find((one) => one.path === path);
    return file && draftOf(file, among);
  };
  const { framed, chips } = framedOf(owedFiles(items), 'viewer', reads);
  const order = [...framed.map((file) => file.id), ...chips.map((file) => file.path)];
  const placeOf = (path: string) => (framed.some((file) => file.id === path) ? IN_FRAME : rowOf(path));

  const focusOn = (place: string, answer: Answer) =>
    section.current?.querySelector<HTMLElement>(`[data-file-answer="${CSS.escape(place)}"] [data-answer="${answer}"]`)?.focus();

  const others = (all: readonly FileDraft[], path: string) => all.filter((one) => one.path !== path);

  const write = (path: string, words: string | null) => {
    const file = items.find((one) => one.path === path);
    if (!file || !onAnswers) return;
    const open = words === null ? [] : [{ path, content: file.content, answer: 'decline' as const, words }];
    onAnswers({ drafts, writing: [...others(writing, path), ...open] });
  };

  const onwardFrom = (path: string) => {
    const to = fileNext(
      order.map((one) => one !== path && said(one) === undefined),
      order.indexOf(path),
    );
    return to === null ? undefined : order[to];
  };

  const say = (path: string, answer: Answer, words: string) => {
    const file = items.find((one) => one.path === path);
    if (!file || !onAnswers) return;
    onAnswers({ drafts: [...others(drafts, path), { path, content: file.content, answer, words }], writing: others(writing, path) });
    const goes = onwardFrom(path) ?? path;
    if (placeOf(goes) === IN_FRAME) setPicked(goes);
    focusOn(placeOf(goes), placeOf(goes) === placeOf(path) ? answer : 'accept');
  };

  const shown = framed.find((file) => file.id === picked) ?? framed[0];
  const answering = (path: string) => ({
    draft: said(path, drafts),
    words: said(path, writing)?.words,
    onWords: (words: string | null) => write(path, words),
    onSay: (answer: Answer, words: string) => say(path, answer, words),
  });
  const onward = shown && onAnswers ? onwardFrom(shown.id) : undefined;
  return { section, framed, chips, shown, onward, show: setPicked, said, answering };
}

/** What a plate says of an answer. */
const MARKED = { accept: 'accepted', decline: 'declined' } as const;

/** The files the gate asks a yes for: the frame, a row for each with no preview, and under each what answers it where the viewer does. */
function Judging({ context }: { context: ViewContext }) {
  const { data, does, lends } = context;
  const { section, framed, chips, shown, onward, show, said, answering } = useJudging({
    items: data.owed?.items ?? [],
    answers: data.judged,
    onAnswers: does.files,
    reads: lends.FileText !== null,
  });
  const marked = framed.map((file) => {
    const draft = said(file.id);
    return draft === undefined ? file : { ...file, answered: MARKED[draft.answer] };
  });
  const answerOf = (path: string, place: string) => does.files && <FileAnswer path={path} place={place} {...answering(path)} />;
  return (
    <div ref={section} data-files-asked className="flex min-w-0 flex-col gap-4 empty:hidden">
      {shown && <Framed context={context} of="gate" files={marked} shown={shown} onShow={show} onward={onward} />}
      {shown && answerOf(shown.id, IN_FRAME)}
      {chips.length > 0 && (
        <ul className="flex flex-col gap-4">
          {chips.map((file) => (
            <OwedRow key={file.path} path={file.path} url={file.url} says={file.says}>
              {answerOf(file.path, rowOf(file.path))}
            </OwedRow>
          ))}
        </ul>
      )}
    </div>
  );
}

/** The answer a file got: yes or no, who and when, and the words of a no. */
function Said({ file: { path, said } }: { file: AnsweredFile }) {
  return (
    <div data-answer-of={path} data-answered={said.answer} className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Body size="medium" component="span" className="font-medium">
          {ANSWERED[said.answer]}
        </Body>
        <Actor actor={said.actor} />
        <Body size="small" component="span" colorRole="on-surface-variant">
          <Instant at={said.at} />
        </Body>
      </div>
      {said.words !== null && (
        <Body size="small" component="p" data-declined-words className="min-w-0 break-words whitespace-pre-wrap">
          {said.words}
        </Body>
      )}
    </div>
  );
}

/** The files the gate asked about, compared as they were then, each with the answer it got; nothing is left to press but what shows one. */
function Answered({ context }: { context: ViewContext }) {
  const { answered } = context.data;
  const [picked, setPicked] = useState<string | null>(null);
  const { framed, chips } = framedOf(answered, 'viewer', context.lends.FileText !== null);
  const shown = framed.find((one) => one.id === picked) ?? framed[0];
  const fileAt = (path: string | undefined) => answered.find((file) => file.path === path);
  const open = fileAt(shown?.id);
  const marked = framed.map((one) => {
    const file = fileAt(one.id);
    return file === undefined ? one : { ...one, answered: MARKED[file.said.answer] };
  });
  return (
    <div data-files-answered className="flex min-w-0 flex-col gap-4">
      {shown && <Framed context={context} of="gate" files={marked} shown={shown} onShow={setPicked} />}
      {open && <Said file={open} />}
      {chips.length > 0 && (
        <ul className="flex flex-col gap-4">
          {chips.map((file) => (
            <OwedRow key={file.path} path={file.path} url={file.url} says={file.says}>
              <Said file={file} />
            </OwedRow>
          ))}
        </ul>
      )}
    </div>
  );
}

/**
 * The files.
 * @param props.context What it is drawn from: the files, what was said of them, and what writes it.
 * @param props.which Those the step handed on, or those its gate asks a yes for.
 */
export function Files({ context, which }: { context: ViewContext; which: 'handed' | 'asked' }) {
  if (which === 'handed') return <Handed context={context} />;
  return context.data.answered.length > 0 ? <Answered context={context} /> : <Judging context={context} />;
}
