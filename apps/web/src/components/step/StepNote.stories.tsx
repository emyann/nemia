import type { Meta, StoryObj } from '@storybook/react-vite';
import { StepNote } from './StepNote';

/** What a step's status has beside it: the try or the round it is on. */
const meta: Meta<typeof StepNote> = { title: 'Run/StepNote', component: StepNote, args: { note: 'try 2, by retries: 1' } };
export default meta;

/** The note, under its step's state. */
export const Noted: StoryObj<typeof StepNote> = {};
