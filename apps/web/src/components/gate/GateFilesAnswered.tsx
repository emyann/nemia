/**
 * The files of a gate already answered, as its step's page shows them: the look's frame over those it can show, compared as they were at
 * the gate, a row for each it cannot, and under each the answer it got, who gave it, when, and the words of a no. Nothing is left to
 * press but what shows a file, and nothing moves.
 */
import { useState } from 'react';
import { FilesFrame } from '@/components/look';
import { Body } from '@/components/ui/ds';
import { filesShown } from '@/lib/filesShown';
import { ANSWERED, type AnsweredFile } from '@/lib/gateAnswered';
import { whenWords } from '@/lib/runWords';
import { useFileRead } from '@/lib/useFileRead';
import { useViewer } from '@/lib/useViewer';
import { Actor } from '../actor/Actor';
import { Markdown } from '../markdown/Markdown';
import { OpenWide } from '../view/OpenWide';
import { GateSection } from './GateSection';
import { OwedRow } from './OwedRow';

/** What a plate says of an answer. */
const MARKED = { accept: 'accepted', decline: 'declined' } as const;

/** The answer a file got: yes or no, who and when, and the words of a no. */
function Said({ file: { path, said }, now }: { file: AnsweredFile; now: Date }) {
  return (
    <div data-answer-of={path} data-answered={said.answer} className="min-w-0 space-y-1">
      <div className="flex flex-wrap items-baseline gap-x-3 gap-y-1">
        <Body size="medium" component="span" className="font-medium">
          {ANSWERED[said.answer]}
        </Body>
        <Actor actor={said.actor} />
        <Body size="small" component="span" colorRole="on-surface-variant">
          {whenWords(new Date(said.at), now)}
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

/** How many files were accepted and declined, in words, a side with none left out. */
const countsOf = (files: readonly AnsweredFile[]) =>
  (['accept', 'decline'] as const)
    .map((answer) => ({ answer, count: files.filter((file) => file.said.answer === answer).length }))
    .filter(({ count }) => count > 0)
    .map(({ answer, count }) => `${count} ${MARKED[answer]}`)
    .join(' · ');

/**
 * The section.
 * @param props.run The run's id.
 * @param props.step The gated step's name.
 * @param props.files The files answered, each with its answer (`answersShown`).
 * @param props.now The instant the times are said at.
 */
export function GateFilesAnswered({ run, step, files, now }: { run: string; step: string; files: readonly AnsweredFile[]; now: Date }) {
  const [picked, setPicked] = useState<string | null>(null);
  const { framed, chips } = filesShown(files, 'viewer');
  const shown = framed.find((one) => one.id === picked) ?? framed[0];
  const read = useFileRead(shown);
  const viewer = useViewer({ run, of: 'gate', step });
  const fileAt = (path: string | undefined) => files.find((file) => file.path === path);
  const marked = framed.map((one) => {
    const file = fileAt(one.id);
    return file === undefined ? one : { ...one, answered: MARKED[file.said.answer] };
  });
  const open = fileAt(shown?.id);

  return (
    <div className="@container/gate min-w-0">
      <GateSection name="answered" title="Changed files" note={countsOf(files)}>
        <div className="flex min-w-0 flex-col gap-4">
          {shown && (
            <FilesFrame
              files={marked}
              shown={shown.id}
              onShow={setPicked}
              read={read}
              markdown={(source) => <Markdown>{source}</Markdown>}
              others={[]}
              action={<OpenWide id={shown.id} link={viewer(shown.id)} />}
            />
          )}
          {open && <Said file={open} now={now} />}
          {chips.length > 0 && (
            <ul className="flex flex-col gap-4">
              {chips.map((file) => (
                <OwedRow key={file.path} path={file.path} url={file.url} says={file.says}>
                  <Said file={file} now={now} />
                </OwedRow>
              ))}
            </ul>
          )}
        </div>
      </GateSection>
    </div>
  );
}
