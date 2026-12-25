/**
 * The body of the viewer's sheet: the file the address names, read and drawn by the viewer its kind and its name pick (`viewerOf`), and
 * the way to its step's other files. Loaded when a file is opened, so no page's first load holds a viewer; the sheet around it is
 * `ViewerSheet`.
 */
import { Option, Schema } from 'effect';
import { useQuery } from '@tanstack/react-query';
import { Link } from '@tanstack/react-router';
import { ChevronLeft, ChevronRight } from 'lucide-react';
import { stepFileQuery } from '@/lib/api/steps';
import type { StepArtifact } from '@/lib/api/tries';
import { useRunRead, useStepsRead } from '@/lib/runView';
import { fileKey, viewedFilesOf } from '@/lib/stepPart';
import { viewOpened } from '@/lib/viewAddress';
import { extensionOf, viewerOf, type Viewer } from '@/lib/viewers';
import { cn, focusRing } from '@/components/ui/ds/utils';
import { Body, Label } from '@/components/ui/ds';
import { Markdown } from '../markdown/Markdown';
import { Json } from '../step/Outcome';
import { bytesWord } from '../run/Artifacts';
import { Picture } from '@/components/look';
import { ReadTrouble } from '@/components/frame/ReadTrouble';
import { FileReading } from './FileReading';

/** A file the api serves: its name, its link and its kind. */
type Served = Extract<StepArtifact, { url: string }>;

/** The viewer of a file: by the kind the api serves it as and its name's extension; none for one it does not serve. */
const viewerOfFile = (file: StepArtifact) => viewerOf({ kind: 'url' in file ? file.kind : null, extension: extensionOf(fileKey(file)) });

/** The file `path` of the step `step` of the run `run`, read (that step alone), and the way to its step's other files. */
export function ViewedFile({ run, step: name, path }: { run: string; step: string; path: string }) {
  const { view: plain, error: runError } = useRunRead(run);
  const { view, error: stepError } = useStepsRead(run, plain, [name]);
  const error = runError ?? stepError;
  const step = view?.steps.find((s) => s.name === name);
  const files = step ? viewedFilesOf(step) : [];
  const at = files.findIndex((f) => fileKey(f) === path);
  const file = files[at];
  return (
    <div data-viewer-sheet={`${name}/${path}`} className="flex flex-col gap-4">
      <div className="flex flex-col gap-2 border-b border-outline-variant pb-4">
        <Body size="medium" colorRole="on-surface-variant">
          {name}
          {file && 'url' in file ? ` · ${bytesWord(file.size)}` : ''}
          {files.length > 1 && at >= 0 ? ` · file ${at + 1} of ${files.length}` : ''}
        </Body>
        {files.length > 1 && at >= 0 && (
          <nav aria-label="The step's other files" className="flex gap-2">
            <Step step={name} to={files[(at - 1 + files.length) % files.length]} words="Previous" />
            <Step step={name} to={files[(at + 1) % files.length]} words="Next" />
          </nav>
        )}
      </div>
      <div>
        {!view && error ? (
          <ReadTrouble what={path} error={error} />
        ) : !view ? (
          <FileReading name={path} />
        ) : !file ? (
          <Body size="medium" data-viewer="missing" className="text-failure">
            No file {path}. Reopen it from the step.
          </Body>
        ) : (
          <Drawn file={file} />
        )}
      </div>
    </div>
  );
}

/** A link to another file of the step, replacing the one shown, so Back still closes the sheet. */
function Step({ step, to, words }: { step: string; to: StepArtifact | undefined; words: 'Previous' | 'Next' }) {
  if (!to) return null;
  const Icon = words === 'Previous' ? ChevronLeft : ChevronRight;
  return (
    <Link
      to="."
      search={(prev: Record<string, unknown>) => viewOpened(prev, { step, path: fileKey(to) })}
      replace
      resetScroll={false}
      data-viewer-step={words.toLowerCase()}
      className={cn('inline-flex items-center gap-1 border border-outline-variant px-2 py-1', focusRing())}
    >
      {words === 'Previous' && <Icon aria-hidden="true" className="size-4" />}
      <Label size="medium" component="span" className="uppercase">
        {words}
      </Label>
      {words === 'Next' && <Icon aria-hidden="true" className="size-4" />}
    </Link>
  );
}

/** A file drawn by its viewer: a picture whole, a text read and drawn as markdown, JSON, a log or text; none, its link. */
function Drawn({ file }: { file: StepArtifact }) {
  const viewer = viewerOfFile(file);
  if (!('url' in file))
    return (
      <Body size="medium" colorRole="on-surface-variant" data-viewer="none">
        {'pruned' in file ? 'Its files were removed by a prune of its files.' : 'The api does not serve this file.'}
      </Body>
    );
  if (viewer === 'picture')
    return <Picture data-viewer="picture" src={file.url} alt={file.name} label={`Reading ${file.name}…`} className="max-w-full" />;
  if (viewer === 'none')
    return (
      <Body size="medium" data-viewer="none">
        No viewer draws this file here.{' '}
        <a href={file.url} target="_blank" rel="noreferrer" className="underline underline-offset-2">
          Open {file.name} in a new tab
        </a>
        .
      </Body>
    );
  return <TextFile file={file} viewer={viewer} />;
}

/**
 * A text file, read, drawn as markdown, as JSON (as it came where it does not parse), or, a log among them, as it is; while its read is
 * out, the shape of its lines under a status that says it is read.
 */
export function TextFile({ file, viewer }: { file: Served; viewer: Exclude<Viewer, 'picture' | 'none'> }) {
  const read = useQuery(stepFileQuery(file.url));
  if (read.error) return <ReadTrouble what={file.name} error={read.error} />;
  if (read.data === undefined) return <FileReading name={file.name} />;
  if (viewer === 'markdown')
    return (
      <div data-viewer="markdown">
        <Markdown>{read.data}</Markdown>
      </div>
    );
  if (viewer === 'json') return <Json data-viewer="json" value={parsed(read.data)} />;
  return (
    <Body size="small" component="div" className="contents">
      <pre data-viewer={viewer} className="font-mono whitespace-pre-wrap break-words">
        {read.data}
      </pre>
    </Body>
  );
}

/** The JSON a text holds, or the text itself where it holds none. */
function parsed(text: string) {
  return Option.getOrElse(Schema.decodeUnknownOption(Schema.fromJsonString(Schema.Unknown))(text), () => text);
}
