/** What a closeout hands on that a part of its view draws, as the api serves each. */
import type { StepCloseout } from 'objects';

/** A file a closeout handed on: its kind, its name, and its link. */
export type StepArtifact = StepCloseout['artifacts'][number];

/** The questions a closeout asked under one of its output's fields. */
type AskedQuestions = StepCloseout['questions'][number];

/** One question a closeout asked. */
export type Question = AskedQuestions['questions'][number];
