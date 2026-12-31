/** What a closeout handed on that no part of a view draws: files it did not name, as chips, and its values. */
import type { StepArtifact } from 'ui/facts/closeoutParts';
import type { StepValue } from '../../lib/api/tries.ts';
import type { ServedFile } from 'ui/facts/filesShown';
import { fileKey } from 'ui/facts/fileKey';
import { bytesWord } from 'ui/facts/bytesWord';
import { useViewer } from '../../lib/useViewer';
import { Body, Chip as KitChip, Label } from 'ui/ds';
import { FileLabel, GoneFiles } from 'ui/parts';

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
