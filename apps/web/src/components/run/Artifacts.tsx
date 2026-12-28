import { useState } from 'react';
import type { StepArtifact } from '../../lib/closeoutParts.ts';
import type { StepValue } from '../../lib/api/tries.ts';
import { countsSaid, filesShown, type ServedFile } from '../../lib/filesShown';
import { fileKey } from '../../lib/fileKey';
import { bytesWord } from '../../lib/bytesWord';
import { useFileRead } from '../../lib/useFileRead';
import { useViewedRun } from '../../lib/useViewedRun';
import { linked } from '../../lib/opens';
import { useViewer } from '../../lib/useViewer';
import { type ViewedAt, viewOpened, viewValue } from '../../lib/viewAddress';
import { Body, Chip as KitChip, Label } from 'ui/ds';
import { Markdown } from '../markdown/Markdown';
import { when } from '../step/StepFacts';
import { FileLabel, FilesFrame, TextLink, OpenWide } from '@/components/look';

/** The step whose files are drawn, and its run. */
type Of = { run: string; step: string };

/**
 * The files a step's closeout named, looked at one at a time in the look's frame (`filesShown` says how each is shown): a line that
 * counts them, the frame and its strip, and under it a chip for each file that is not read here, JSON opening the viewer and any other
 * the file itself; then a line for each the api does not serve. Open wide, at the end of the frame's line, opens the file shown in the
 * viewer's sheet, which grows out of it. Which file is shown is its own to keep, the first to begin with.
 * @param props.artifacts The files, in the closeout's order.
 * @param props.run The run's id.
 * @param props.step The step's name.
 */
export function Artifacts({ artifacts, run, step }: { artifacts: readonly StepArtifact[] } & Of) {
  const [picked, setPicked] = useState<string | null>(null);
  const { framed, chips, lines } = filesShown(artifacts, 'panel');
  const shown = framed.find((file) => file.id === picked) ?? framed[0];
  const read = useFileRead(shown);
  const viewer = useViewer({ run, of: 'step', step });
  const counts = countsSaid(framed);
  return (
    <div data-artifacts className="flex min-w-0 flex-col gap-4">
      <FilesFrame
        files={framed}
        shown={shown?.id ?? ''}
        onShow={setPicked}
        read={read}
        markdown={(source) => <Markdown>{source}</Markdown>}
        others={chips.map((file) => ({
          name: file.name,
          size: bytesWord(file.size),
          ...(file.kind === 'text' ? viewer(fileKey(file)) : { opens: 'tab', href: file.url }),
        }))}
        head={
          counts === null ? undefined : (
            <Body size="medium" component="span" colorRole="on-surface-variant" data-files-count>
              {counts}
            </Body>
          )
        }
        action={shown && <OpenWide id={shown.id} link={viewer(shown.id)} />}
      />
      <Unserved files={lines} />
    </div>
  );
}

/** The files the api does not serve, a line each: its path, and when it went for one a prune removed. Nothing for none. */
function Unserved({ files }: { files: readonly StepArtifact[] }) {
  if (files.length === 0) return null;
  return (
    <Body size="small" component="div">
      <ul className="flex flex-col gap-1">
        {files.map((file) => (
          <li key={fileKey(file)} data-artifact={'pruned' in file ? 'pruned' : 'path'} className="min-w-0 font-mono break-all">
            {'pruned' in file ? <span className="text-on-surface-variant">{fileKey(file)}</span> : fileKey(file)}
            {'pruned' in file && <span className="font-sans text-on-surface-variant"> — pruned {when(file.prunedAt)}</span>}
          </li>
        ))}
      </ul>
    </Body>
  );
}

/**
 * The files of a step its closeout did not name: each a chip with its name and its size that opens the viewer's sheet at it, and a line
 * for each the api does not serve. A name longer than the room is cut in its middle, whole in its title.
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
              <KitChip {...linked(viewer(fileKey(file)))} className="max-w-full" classNames={{ label: 'min-w-0' }}>
                <FileLabel name={file.name} size={bytesWord(file.size)} />
              </KitChip>
            </li>
          ))}
        </ul>
      )}
      <Unserved files={files.filter((file) => !('url' in file))} />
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
