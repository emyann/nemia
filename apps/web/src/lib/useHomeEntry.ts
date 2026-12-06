import { useQuery } from '@tanstack/react-query';
import { useNavigate } from '@tanstack/react-router';
import { useEffect, useState } from 'react';
import { readinessQuery } from './api/readiness.ts';
import { readHarnessSkipped } from './harnessSkip.ts';
import { homeEntry } from './welcome.ts';

/**
 * What Home does as it is entered (`homeEntry`), decided once while Home stays mounted: the first answer that is not `wait` is held, so
 * a later readiness read never sends a person already on Home away. A `welcome` goes to `/welcome`, replacing Home in the history.
 * @param listsAFactory Whether the factories read lists a factory besides the default.
 */
export function useHomeEntry(listsAFactory: boolean) {
  const read = useQuery(readinessQuery);
  const navigate = useNavigate();
  const now = homeEntry(read.data?.pieces, read.isError || read.failureCount > 0, listsAFactory, readHarnessSkipped());
  const [held, hold] = useState(now === 'wait' ? undefined : now);
  if (held === undefined && now !== 'wait') hold(now);
  const entry = held ?? now;
  useEffect(() => {
    if (entry === 'welcome') void navigate({ to: '/welcome', replace: true });
  }, [entry, navigate]);
  return entry;
}
