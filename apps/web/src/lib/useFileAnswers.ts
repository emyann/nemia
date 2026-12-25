/**
 * What a person has answered of the files a gate asks about, kept until its press sends it (`lib/gateOwed.ts` decides, this holds).
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { whoamiQuery } from './api/tokens';
import { type FileDraft, filesBody, filesLeft, filesPress, filesSent, mayAnswer } from './gateOwed';
import type { StepView } from './runView';

/**
 * The files the gate of `step` asks about, null where it lists none and says nothing of why, with what the person said of them so far:
 * how many are left, whether one is declined, what the press does of them, what it sends, and whether the viewer may answer the gate at
 * all. An answer belongs to a file at the content it was seen at: once the branch moves the file, it is left again.
 * @param step The gated step.
 */
export function useFileAnswers(step: StepView) {
  const [drafts, setDrafts] = useState<readonly FileDraft[]>([]);
  const holders = step.gate?.role?.holders ?? null;
  const me = useQuery({ ...whoamiQuery, enabled: holders !== null }).data?.status.userInfo.username ?? null;
  const files = step.gate?.files;
  const items = files?.items ?? [];
  return {
    files: files !== undefined && (items.length > 0 || files.message !== null) ? files : null,
    drafts,
    setDrafts,
    may: mayAnswer(holders, me),
    left: filesLeft(items, drafts).length,
    press: filesPress(items, drafts),
    declined: filesSent(items, drafts).some((one) => one.words !== ''),
    body: items.length > 0 ? { files: filesBody(filesSent(items, drafts)) } : {},
  };
}
