/**
 * The files a gate asks a yes for, judged one at a time: the look's frame over those it can show, a row for each it cannot, and Accept or
 * Decline for each. An answer goes on to the next file left and leaves the focus where it was, so a person answers with one key; nothing
 * is sent until the gate's press (`Gate.tsx`), and any answer can be changed before it. What moves comes from a press: the count rolls
 * and the words of a decline unfold. The pictures never do.
 */
import { type ReactNode, useEffect, useRef, useState } from 'react';
import { Choice, ChoiceGroup, FileLabel, FilesFrame, RollingCount } from '@/components/look';
import { Body, Button, Chip, Disclosure, DisclosurePanel, TextField } from '@/components/ui/ds';
import { filesShown } from '@/lib/filesShown';
import { answersStanding, draftOf, type FileAnswers, type FileDraft, fileNext, filesLeft, type OwedFiles, owedFiles } from '@/lib/gateOwed';
import { useFileRead } from '@/lib/useFileRead';
import { useViewer } from '@/lib/useViewer';
import { Markdown } from '../markdown/Markdown';
import { OpenWide } from '../view/OpenWide';
import { GateSection } from './GateSection';

/** A person's yes or no. */
type Answer = FileDraft['answer'];

/** What is told of an answer given: the yes or the no, and the words of a no. */
type OnSay = (answer: Answer, words: string) => void;

/** The place of the answers of the file the frame shows, among those of the rows, each at its path. */
const IN_FRAME = 'frame';
const rowOf = (path: string) => `row:${path}`;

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

/** What the section is handed: see `GateOwed`. */
type Owed = {
  files: OwedFiles;
  answers: FileAnswers;
  onAnswers: ((answers: FileAnswers) => void) | null;
};

/** The files in the order they are drawn, the one the frame shows, and what an answer does: it goes on to the next one left. */
function useJudging({ files: { items }, answers, onAnswers }: Owed) {
  const section = useRef<HTMLDivElement>(null);
  const [picked, setPicked] = useState<string | null>(null);
  const { drafts, writing } = answers;
  const standing = answersStanding(answers);
  const said = (path: string, among: readonly FileDraft[] = standing) => {
    const file = items.find((one) => one.path === path);
    return file && draftOf(file, among);
  };
  const { framed, chips } = filesShown(owedFiles(items), 'viewer');
  const left = filesLeft(items, standing);
  const free = left.filter((file) => draftOf(file, writing) === undefined);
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

  const acceptAll = () => {
    const [first] = order;
    if (!onAnswers || first === undefined) return;
    const yes = free.map(({ path, content }) => ({ path, content, answer: 'accept' as const, words: '' }));
    onAnswers({ drafts: [...drafts.filter((d) => !yes.some((y) => y.path === d.path)), ...yes], writing });
    focusOn(placeOf(first), 'accept');
  };

  const shown = framed.find((file) => file.id === picked) ?? framed[0];
  const answering = (path: string) => ({
    draft: said(path, drafts),
    words: said(path, writing)?.words,
    onWords: (words: string | null) => write(path, words),
    onSay: (answer: Answer, words: string) => say(path, answer, words),
  });
  const onward = shown && onAnswers ? onwardFrom(shown.id) : undefined;
  return { section, framed, chips, left, free, shown, onward, show: setPicked, said, answering, acceptAll };
}

/** What a plate says of an answer. */
const ANSWERED = { accept: 'accepted', decline: 'declined' } as const;

/** A file with no preview: a chip that opens it in a new tab, a word where it was added or removed, and its answers. */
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

/**
 * The section of the files a gate asks about: how many are left, the frame, whose file opens wide in the viewer's sheet whoever looks, and
 * a row for each file with no preview.
 * @param props.run The run's id.
 * @param props.step The gated step's name.
 * @param props.files The files the gate lists, and why they are not read where they are not.
 * @param props.answers What the person said so far, and the words they are still writing.
 * @param props.onAnswers Told both each time one changes; null for a viewer who may not answer, who sees the files alone.
 */
export function GateOwed({ run, step, files, answers, onAnswers }: Owed & { run: string; step: string }) {
  const { section, framed, chips, left, free, shown, onward, show, said, answering, acceptAll } = useJudging({ files, answers, onAnswers });
  const read = useFileRead(shown);
  const viewer = useViewer({ run, of: 'gate', step });
  const marked = framed.map((file) => {
    const draft = said(file.id);
    return draft === undefined ? file : { ...file, answered: ANSWERED[draft.answer] };
  });
  const answerOf = (path: string, place: string) => onAnswers && <FileAnswer path={path} place={place} {...answering(path)} />;

  return (
    <GateSection
      name="owed"
      title="Changed files"
      note={
        files.message ?? (
          <span data-files-left={left.length}>
            <RollingCount value={left.length} /> left
          </span>
        )
      }
      action={
        onAnswers && left.length > 1 && free.length > 0 ? (
          <Button variant="outlined" size="xsmall" data-accept-all onPress={acceptAll}>
            Accept all
          </Button>
        ) : undefined
      }
    >
      <div ref={section} className="flex min-w-0 flex-col gap-4 empty:hidden">
        {shown && (
          <FilesFrame
            files={marked}
            shown={shown.id}
            onShow={show}
            onward={onward}
            read={read}
            markdown={(source) => <Markdown>{source}</Markdown>}
            others={[]}
            action={<OpenWide id={shown.id} link={viewer(shown.id)} />}
          />
        )}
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
    </GateSection>
  );
}
