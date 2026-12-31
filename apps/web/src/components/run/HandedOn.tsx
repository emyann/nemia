/** What a closeout handed on that no part of a view draws: files it did not name, as chips, its folder in a line, and its values. */
import type { StepArtifact } from 'ui/facts/closeoutParts';
import type { StepValue } from '../../lib/api/tries.ts';
import type { ServedFile } from 'ui/facts/filesShown';
import { fileKey } from 'ui/facts/fileKey';
import { bytesWord } from 'ui/facts/bytesWord';
import { useViewedRun } from '../../lib/useViewedRun';
import { useViewer } from '../../lib/useViewer';
import { type ViewedAt, viewOpened, viewValue } from '../../lib/viewAddress';
import { Body, Chip as KitChip, Label } from 'ui/ds';
import { FileLabel, GoneFiles } from 'ui/parts';
import { TextLink } from '@/components/look';

/** The step whose files are drawn, and its run. */
type Of = { run: string; step: string };

/**
 * The files of a step its closeout did not name: each a chip with its name and its size that opens the viewer's sheet at it, and a row
 * for each with nothing to open, which says which of its bytes are gone. A name longer than the room is cut in its middle, whole in its
 * title.
 * @param props.files The files.
 * @param props.run The run's id.
 * @param props.step The step's name.
 */
export function FileChips({ files, run, step }: { files: readonly StepArtifact[] } & Of) {
  const viewer = useViewer({ run, of: 'step', step });
  const served = files.filter((file): file is ServedFile => 'url' in file);
  return (
    <div data-file-chips className="flex min-w-0 flex-col gap-2">
      {served.length > 0 && (
        <ul className="flex flex-wrap gap-2">
          {served.map((file) => (
            <li
              key={fileKey(file)}
              data-artifact={file.kind}
              data-opens-view={fileKey(file)}
              title={`Open ${file.name}`}
              className="inline-flex max-w-full min-w-0"
            >
              <KitChip {...viewer(fileKey(file))} className="max-w-full" classNames={{ label: 'min-w-0' }}>
                <FileLabel name={file.name} size={bytesWord(file.size)} />
              </KitChip>
            </li>
          ))}
        </ul>
      )}
      <GoneFiles files={files.filter((file) => !('url' in file))} />
    </div>
  );
}

/**
 * How much a step's folder holds, in one line: how many files, their size, and a link that opens the first served in the viewer's sheet,
 * whose tree lists them all; an empty folder said so.
 * @param props.files The files of the folder.
 * @param props.run The run's id.
 * @param props.step The step's name.
 */
export function FolderLine({ files, run, step }: { files: readonly StepArtifact[] } & Of) {
  const served = files.filter((file): file is ServedFile => 'url' in file);
  if (files.length === 0) return <>Its folder is empty.</>;
  return (
    <span className="flex flex-wrap items-center gap-x-1">
      Its folder: {files.length} {files.length === 1 ? 'file' : 'files'}
      {served.length > 0 && <> · {bytesWord(served.reduce((sum, file) => sum + file.size, 0))}</>}
      {served[0] && (
        <span data-opens-view={fileKey(served[0])} className="font-medium underline underline-offset-4">
          <OpensFolder run={run} view={{ of: 'step', step, path: fileKey(served[0]) }} />
        </span>
      )}
    </span>
  );
}

/** The link that opens a folder in the viewer at the file `view` names, where `useViewer` opens it. */
function OpensFolder({ run, view }: { run: string; view: ViewedAt }) {
  return useViewedRun() === run ? (
    <TextLink to="." search={(prev) => viewOpened(prev, view)} routerOptions={{ resetScroll: false }}>
      Open
    </TextLink>
  ) : (
    <TextLink to="/runs/$runId" params={{ runId: run }} search={{ view: viewValue(view) }} target="_blank" rel="noreferrer">
      Open
    </TextLink>
  );
}

const linkClass = 'font-mono font-medium text-on-surface underline underline-offset-2';

/**
 * The values a closeout handed on beside its files: each its name as a label, then the value, a link opening in a new tab where the api
 * found it an http(s) address (`link`), else the value as text. Nothing for none.
 */
export function Values({ values }: { values: readonly StepValue[] }) {
  if (!values.length) return null;
  return (
    <Body size="small" component="div" className="contents">
      <ul data-values className="mt-1 flex flex-col gap-1">
        {values.map((v, i) => (
          <li key={`${i}:${v.name}`} data-value={v.name} className="break-all">
            <Label size="small" component="span" colorRole="on-surface-variant" className="uppercase">
              {v.name}
            </Label>{' '}
            {v.link ? (
              <a href={v.link} target="_blank" rel="noreferrer" className={linkClass}>
                {v.value}
              </a>
            ) : (
              <span className="font-mono">{v.value}</span>
            )}
          </li>
        ))}
      </ul>
    </Body>
  );
}
