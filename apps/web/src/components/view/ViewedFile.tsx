/**
 * The body of the viewer's sheet: the file the address names, in the look's frame with the files of its step beside it (`filesShown`),
 * every line of a text drawn. Another file chosen, by the strip or an arrow, takes the address's place, so Back still closes the sheet.
 * Loaded when a file is opened, so no page's first load holds it; the sheet around it is `ViewerSheet`.
 */
import type { ReactNode } from 'react';
import { useNavigate } from '@tanstack/react-router';
import type { StepArtifact } from '@/lib/api/tries';
import { fileNamed, filesShown, type FramedFile } from '@/lib/filesShown';
import { useRunRead, useStepsRead } from '@/lib/runView';
import { fileKey, stepFilesOf } from '@/lib/stepPart';
import { useFileRead } from '@/lib/useFileRead';
import { viewOpened } from '@/lib/viewAddress';
import { Body, Label } from '@/components/ui/ds';
import { FilesFrame } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { Markdown } from '../markdown/Markdown';
import { FileReading } from './FileReading';

/** The file `path` of the step `step` of the run `run`, that step alone read, in the frame with the files it stands among. */
export function ViewedFile({ run, step: name, path }: { run: string; step: string; path: string }) {
  const { view: plain, error: runError } = useRunRead(run);
  const { view, error: stepError } = useStepsRead(run, plain, [name]);
  const error = runError ?? stepError;
  const step = view?.steps.find((s) => s.name === name);
  const { named, unnamed } = step ? stepFilesOf(step) : { named: [], unnamed: [] };
  const file = fileNamed([...named, ...unnamed], path);
  const key = file && fileKey(file);
  const among = [named, unnamed].map((files) => filesShown(files, 'viewer').framed).find((files) => files.some((one) => one.id === key));
  return (
    <div data-viewer-sheet={`${name}/${path}`}>
      {!view && error ? (
        <ReadTrouble what={path} error={error} />
      ) : !view ? (
        <FileReading name={path} />
      ) : !file ? (
        <Body size="medium" data-viewer="missing" className="text-failure">
          No file {path}. Reopen it from the step.
        </Body>
      ) : among && key !== undefined ? (
        <Framed step={name} files={among} shown={key} />
      ) : (
        <Unframed file={file} />
      )}
    </div>
  );
}

/** The frame at the sheet's width, the file `shown` of `files` in it, which the address follows. */
function Framed({ step, files, shown }: { step: string; files: readonly FramedFile[]; shown: string }) {
  const navigate = useNavigate();
  const file = files.find((one) => one.id === shown);
  const read = useFileRead(file);
  return (
    <FilesFrame
      files={files}
      shown={shown}
      onShow={(path) =>
        void navigate({
          to: '.',
          search: (prev: Record<string, unknown>) => viewOpened(prev, { step, path }),
          replace: true,
          resetScroll: false,
        })
      }
      read={read}
      markdown={(source) => <Markdown>{source}</Markdown>}
      others={[]}
      head={<Hints several={files.length > 1} pair={file?.kind === 'pair'} />}
      whole
      takesFocus
    />
  );
}

/** A key as it is written on its cap. */
function Key({ children }: { children: ReactNode }) {
  return (
    <Label size="medium" component="span" className="border border-outline-variant px-1.5 py-0.5 font-mono text-on-surface">
      {children}
    </Label>
  );
}

/** What the keys do, where there is room to say it: the arrows with `several` files, B on a `pair`, and Escape. */
function Hints({ several, pair }: { several: boolean; pair: boolean }) {
  return (
    <Body size="medium" component="div" colorRole="on-surface-variant" data-key-hints className="hidden items-center gap-4 @3xl/files:flex">
      {several && (
        <span className="flex items-center gap-1.5">
          <Key>←</Key>
          <Key>→</Key>
          change
        </span>
      )}
      {pair && (
        <span className="flex items-center gap-1.5">
          <Key>B</Key>
          blink
        </span>
      )}
      <span className="flex items-center gap-1.5">
        <Key>Esc</Key>
        close
      </span>
    </Body>
  );
}

/** A file the frame does not draw, in words: removed by a prune, not served, or of a kind with no viewer, with its link. */
function Unframed({ file }: { file: StepArtifact }) {
  if (!('url' in file))
    return (
      <Body size="medium" colorRole="on-surface-variant" data-viewer="none">
        {'pruned' in file ? 'Its files were removed by a prune of its files.' : 'The api does not serve this file.'}
      </Body>
    );
  return (
    <Body size="medium" data-viewer="none">
      No viewer draws this file here.{' '}
      <a href={file.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
        Open {file.name} in a new tab
      </a>
      .
    </Body>
  );
}
