/**
 * The files a step left, as far as a person opened them (`stepFilesQuery`), read again where the step moved: every page
 * open, so none a person opened is lost.
 */
import { useInfiniteQuery } from '@tanstack/react-query';
import { useEffect, useRef } from 'react';
import { stepFilesQuery } from './api/steps';
import { filesStamp } from './lifecyclePath';
import type { StepView } from './runView';

/**
 * The pages read of the step's files folder.
 * @param run The run's id.
 * @param step The step, as the run's view has it; undefined where the run has no such step.
 * @param enabled Whether they are read.
 */
export function useStepFiles(run: string, step: StepView | undefined, enabled = true) {
  const pages = useInfiniteQuery({ ...stepFilesQuery(run, step?.name ?? ''), enabled });
  const { refetch } = pages;
  const stamp = enabled && step ? filesStamp(step) : null;
  const last = useRef(stamp);
  useEffect(() => {
    const was = last.current;
    last.current = stamp;
    if (was !== null && stamp !== null && was !== stamp) void refetch();
  }, [stamp, refetch]);
  return pages;
}
