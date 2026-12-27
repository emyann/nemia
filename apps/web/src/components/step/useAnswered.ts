import { useState } from 'react';
import type { RunDetail } from '@/lib/runView';

/**
 * A run whose step a person has just answered here, until the run is read again: what holds the step's answer calls `onAnswered` (the
 * `Answered` it gives), and `shown` is the run with that answer sent, as the api serves it on its next read, for what says where the step
 * stands. The gate itself keeps the run as it was read.
 * @param run The run, as it was last read; undefined while it is read.
 * @param step The step's name.
 */
export function useAnswered<R extends RunDetail | undefined>(run: R, step: string) {
  const [answered, setAnswered] = useState<{ run: R; at: string } | null>(null);
  const onAnswered = () => setAnswered({ run, at: new Date().toISOString() });
  if (run === undefined || answered?.run !== run) return { shown: run, onAnswered };
  const pendingAsk = { act: 'retry' as const, at: answered.at };
  const steps = run.steps.map((one) => (one.name === step ? { ...one, pendingAsk } : one));
  return { shown: { ...run, steps }, onAnswered };
}
