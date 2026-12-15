import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { Body } from '@/components/ui/ds';
import { Glyph } from './Glyph';
import { MarkdownEditor, type MarkdownEditorProps } from './MarkdownEditor';

const SOURCE = [
  '---',
  'kind: step',
  'consumes: specs',
  'place: git',
  'skills: shadcn, look, see-a-dashboard, tsverify, apps/web:ds-build, apps/web:ds-theme, running-tests-before-a-push',
  'mcp: playwright, github',
  'context: 400k',
  'effort: medum',
  'memoryRequest: ${{ settings.implementMemoryRequest }}',
  'codeMode: true',
  'claude:',
  '  fence:',
  '    disallowedTools: Bash(*:4318*), Bash(*:4317*), Bash(npx vitest), Bash(* npx vitest), Bash(npx vitest run)',
  'budget: 50',
  'checkMemory: 4Gi',
  'retry: 2',
  'tally: workedOut.topic=*',
  '---',
  '${{ if settings.github }}',
  '',
  '**Open the pull request before you sign off**, once a round and after you merged the base: this run\'s change is judged on GitHub.',
  'Your fence refuses every `git push` and every `gh` call, so the push is one frozen script, read from the run\'s frozen files.',
  '',
  '```',
  'node "$WF_CARRIED_FILES/pull-request.ts" branch',
  '```',
].join('\n');

const PROBLEMS = [
  { line: 3, column: 11, message: 'implement: reads specs, which no node produces.' },
  { line: 8, column: 9, message: 'medum is no effort claude knows.' },
  { line: 16, column: 1, message: 'implement: retry is not a key a node has.' },
];

/** The editor with the state a page gives it: the text it holds, typed on. */
function Held(props: Omit<MarkdownEditorProps, 'onText'> & { width: number }) {
  const [text, setText] = useState(props.text);
  const { width, ...rest } = props;
  return (
    <div style={{ width }}>
      <MarkdownEditor {...rest} text={text} dirty={text !== props.text} onText={setText} />
    </div>
  );
}

/**
 * The look's markdown editor, on CodeMirror 6, themed to the board's colours: line numbers, the frontmatter on its own ground, the
 * problems of a check marked on their lines, and a pattern boxed. A page gives it the check's answer and Save; the editor names no
 * workflow. At 360 pixels its header wraps and its lines scroll sideways inside it.
 */
const meta: Meta<typeof Held> = {
  title: 'Look/MarkdownEditor',
  component: Held,
  args: {
    name: 'implement.md',
    glyph: <Glyph name="doc" size={16} />,
    text: SOURCE,
    boxed: '\\$\\{\\{[^}]*\\}\\}',
    width: 900,
    status: { word: 'Valid', ink: 'rest' },
  },
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Waits for the editor's code to load, and its text. */
const loaded = async (root: HTMLElement) => {
  await waitFor(() => expect(root.querySelector('.cm-content')).not.toBeNull(), { timeout: 10000 });
};

/** A file with no problem: its lines numbered, its frontmatter on its own ground, a template tag boxed. */
export const Clean: Story = {
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(canvasElement.querySelectorAll('.cm-line').length).toBeGreaterThan(20);
    await expect(canvasElement.querySelectorAll('.cm-frontmatter').length).toBe(18);
    await expect(canvasElement.querySelector('.cm-boxed')).toHaveTextContent('{{ settings.implementMemoryRequest }}');
    await expect(canvasElement.querySelector('.cm-lint-marker')).toBeNull();
    await settled(canvasElement);
  },
};

/** Three problems: a dot in the gutter and a wavy underline on each line, and the status says so. */
export const Problems: Story = {
  args: { problems: PROBLEMS, status: { word: '3 problems', ink: 'failure' } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await waitFor(() => expect(canvasElement.querySelectorAll('.cm-lint-marker-error').length).toBe(3));
    await expect(canvasElement.querySelectorAll('.cm-lintRange-error').length).toBe(3);
    await expect(canvasElement.querySelector('[data-editor-status]')).toHaveTextContent('3 problems');
    await settled(canvasElement);
  },
};

/** The same at 360 pixels: the header wraps, the long lines scroll inside the editor and the page does not. */
export const ProblemsNarrow: Story = {
  args: { problems: PROBLEMS, width: 360, status: { word: '3 problems', ink: 'failure' } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await waitFor(() => expect(canvasElement.querySelectorAll('.cm-lint-marker-error').length).toBe(3));
    const frame = canvasElement.querySelector<HTMLElement>('[data-markdown-editor]')!;
    await expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
    const scroller = canvasElement.querySelector<HTMLElement>('.cm-scroller')!;
    await expect(scroller.scrollWidth).toBeGreaterThan(scroller.clientWidth);
    await settled(canvasElement);
  },
};

/** A workflow that is not yours: the text is source, takes no typing, and the header says Source. */
export const ReadOnly: Story = {
  args: { readOnly: true, status: { word: 'Read only', ink: 'rest' } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    await expect(canvasElement.querySelector('.cm-content')).toHaveAttribute('contenteditable', 'false');
    await expect(canvasElement.querySelector('[data-markdown-editor]')).toHaveTextContent('Source');
    await settled(canvasElement);
  },
};

/** At 360 pixels, read only. */
export const ReadOnlyNarrow: Story = {
  args: { readOnly: true, width: 360, status: { word: 'Read only', ink: 'rest' } },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    const frame = canvasElement.querySelector<HTMLElement>('[data-markdown-editor]')!;
    await expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
    await settled(canvasElement);
  },
};

/** Read draws what the page hands it in place of the text; Write brings the text back. */
export const Read: Story = {
  args: {
    read: (
      <Body size="medium" component="p">
        What a reader sees of the file.
      </Body>
    ),
  },
  play: async ({ canvasElement, userEvent }) => {
    await loaded(canvasElement);
    const read = [...canvasElement.querySelectorAll<HTMLElement>('[role=radio], [role=button]')].find((one) => one.textContent === 'Read')!;
    await userEvent.click(read);
    await expect(canvasElement.querySelector('[data-editor-read]')).toHaveTextContent('What a reader sees of the file.');
    await expect(canvasElement.querySelector('[data-editor-text]')).not.toBeVisible();
    await settled(canvasElement);
  },
};

/** At 360 pixels, in Read. */
export const ReadNarrow: Story = {
  args: {
    width: 360,
    read: (
      <Body size="medium" component="p">
        What a reader sees of the file.
      </Body>
    ),
  },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    const frame = canvasElement.querySelector<HTMLElement>('[data-markdown-editor]')!;
    await expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
    await settled(canvasElement);
  },
};
