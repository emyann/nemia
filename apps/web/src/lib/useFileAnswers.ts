/**
 * What a person has answered of the files a gate asks about, kept until its press sends it (`lib/gateOwed.ts` decides, this holds).
 */
import { useQuery } from '@tanstack/react-query';
import { useState } from 'react';
import { whoamiQuery } from './api/tokens';
import { answersStanding, draftOf, type FileAnswers, filesBody, filesLeft, filesPress, filesSent, mayAnswer } from './gateOwed';
import type { StepView } from './runView';

/**
 * The files the gate of `step` asks about, null where it lists none and says nothing of why, with what the person said of them so far:
 * how many are left, whether one is declined, what the press does of them, what it sends, and whether the viewer may answer the gate at
 * all. An answer belongs to a file at the content it was seen at: once the branch moves the file, it is left again. A file whose words
 * are being written is left too, so no press sends the gate past them. A viewer the api did not name may answer, and the api judges it.
 * @param step The gated step.
 */
export function useFileAnswers(step: StepView) {
  const [answers, setAnswers] = useState<FileAnswers>({ drafts: [], writing: [] });
  const drafts = answersStanding(answers);
  const holders = step.gate?.role?.holders ?? null;
  const who = useQuery({ ...whoamiQuery, enabled: holders !== null });
  const me = who.data?.status.userInfo.username ?? null;
  const files = step.gate?.files;
  const items = files?.items ?? [];
  return {
    files: files !== undefined && (items.length > 0 || files.message !== null) ? files : null,
    answers,
    setAnswers,
    may: mayAnswer(me === null && who.isError ? null : holders, me),
    writing: items.filter((one) => draftOf(one, answers.writing)?.words.trim()).map((one) => one.path),
    left: filesLeft(items, drafts).length,
    press: filesPress(items, drafts),
    declined: filesSent(items, drafts).some((one) => one.words !== ''),
    body: items.length > 0 ? { files: filesBody(filesSent(items, drafts)) } : {},
  };
}
