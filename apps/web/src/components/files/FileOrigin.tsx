import type { Product } from 'objects';
import { TextLink } from '@/components/look';
import { FileName } from 'ui/parts';

/**
 * The run and the step a file came from: each a link to its page, or its name alone where the run was deleted, a long one cut in its
 * middle.
 * @param props.file The file, as the list has it.
 */
export function FileOrigin({ file: { spec, status } }: { file: Product }) {
  const { run, step } = spec;
  const there = status.owner === 'present';
  return (
    <span data-file-origin={status.owner} className="flex min-w-0 items-baseline gap-1.5 font-mono">
      <span className="flex min-w-0">
        {there ? (
          <TextLink to="/runs/$runId" params={{ runId: run }} search={{}} className="flex min-w-0">
            <FileName name={run} />
          </TextLink>
        ) : (
          <FileName name={run} />
        )}
      </span>
      {step !== undefined && (
        <>
          <span aria-hidden className="text-on-surface-variant">
            /
          </span>
          <span className="flex max-w-1/2 min-w-0 shrink-0">
            {there ? (
              <TextLink to="/runs/$runId/steps/$step" params={{ runId: run, step }} search={{}} className="flex min-w-0">
                <FileName name={step} />
              </TextLink>
            ) : (
              <FileName name={step} />
            )}
          </span>
        </>
      )}
    </span>
  );
}
