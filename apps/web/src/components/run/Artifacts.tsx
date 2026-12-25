import { useState } from 'react';
import { useRouter, useRouterState } from '@tanstack/react-router';
import { FileText, Maximize2 } from 'lucide-react';
import type { StepArtifact, StepValue } from '../../lib/api/tries.ts';
import { countsSaid, filesShown, type ServedFile } from '../../lib/filesShown';
import { fileKey } from '../../lib/stepPart';
import { useFileRead } from '../../lib/useFileRead';
import { useViewedRun } from '../../lib/useViewedRun';
import { viewOpened, viewValue } from '../../lib/viewAddress';
import { Body, Chip as KitChip, IconButton, Label, Tooltip, TooltipTrigger } from '../ui/ds';
import { Markdown } from '../markdown/Markdown';
import { when } from '../step/Facts';
import { FilesFrame } from '@/components/look';

/**
 * Bytes as a person reads them, as the CLI's `decide` prints a file's size and the CLI's `prune` a worktree's (`sizeOf`).
 *
 * @param bytes the size, in bytes
 */
export const bytesWord = (bytes: number) =>
  bytes < 1024
    ? `${bytes} B`
    : bytes < 1024 ** 2
      ? `${(bytes / 1024).toFixed(1)} KB`
      : bytes < 1024 ** 3
        ? `${(bytes / 1024 ** 2).toFixed(1)} MB`
        : `${(bytes / 1024 ** 3).toFixed(2)} GB`;

/** The step whose files are drawn, and its run. */
type Of = { run: string; step: string };

/**
 * Where a file of the step opens in the viewer's sheet, as a link takes it: over this page by its address (`?view=<step>/<path>`, a push
 * that keeps the page's scroll, so Back closes it) where the address names the step's run, and else, at a gate on a page that is no
 * page of its run, on the run's own page in a new tab, so an answer not yet sent is kept.
 */
function useViewer({ run, step }: Of) {
  const router = useRouter();
  const here = useViewedRun() === run;
  const search = useRouterState({ select: (state) => state.location.search as Record<string, unknown> });
  return (path: string) => {
    const view = { step, path };
    return here
      ? ({ opens: 'here', href: router.buildLocation({ to: '.', search: viewOpened(search, view) } as never).href } as const)
      : ({ opens: 'tab', href: `/runs/${encodeURIComponent(run)}?view=${encodeURIComponent(viewValue(view))}` } as const);
  };
}

/** The props of a link the kit draws, by where it opens. */
const linked = ({ opens, href }: { opens: 'here' | 'tab'; href: string }) =>
  opens === 'here' ? { href, routerOptions: { resetScroll: false } } : { href, target: '_blank', rel: 'noreferrer' };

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
  const viewer = useViewer({ run, step });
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
        action={
          shown && (
            <TooltipTrigger>
              <IconButton
                variant="standard"
                size="small"
                icon={Maximize2}
                aria-label="Open wide"
                data-opens-view={shown.id}
                {...linked(viewer(shown.id))}
              />
              <Tooltip>Open wide</Tooltip>
            </TooltipTrigger>
          )
        }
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

/** The glyph of a file, at the size the kit's chip hands its icon. */
function FileGlyph({ size, className }: { size?: number; className?: string }) {
  return <FileText aria-hidden="true" size={size} className={className} />;
}

/**
 * The files of a step its closeout did not name: each a chip with its name and its size that opens the viewer's sheet at it, and a line
 * for each the api does not serve. A name longer than the room is cut, whole in its title.
 * @param props.files The files.
 * @param props.run The run's id.
 * @param props.step The step's name.
 */
export function FileChips({ files, run, step }: { files: readonly StepArtifact[] } & Of) {
  const viewer = useViewer({ run, step });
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
              <KitChip
                {...linked(viewer(fileKey(file)))}
                icon={FileGlyph}
                className="max-w-full"
                classNames={{ label: 'truncate font-mono tracking-normal normal-case' }}
              >
                {file.name} · {bytesWord(file.size)}
              </KitChip>
            </li>
          ))}
        </ul>
      )}
      <Unserved files={files.filter((file) => !('url' in file))} />
    </div>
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
