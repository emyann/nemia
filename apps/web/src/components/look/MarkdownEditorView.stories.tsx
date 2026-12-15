import { useState } from 'react';
import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect, waitFor } from 'storybook/test';
import { settled } from '../../../.storybook/play';
import { Body } from '@/components/ui/ds';
import { Glyph } from './Glyph';
import type { MarkdownEditorProps } from './MarkdownEditor';
import { MarkdownEditorView } from './MarkdownEditorView';

const SOURCE = ['---', 'kind: step', 'place: git', 'budget: 50', '---', 'Say what the change does.', ''].join('\n');

/** The editor's body with the state a page gives it: the text it holds, typed on, in a column `width` pixels wide. */
function Held(props: Omit<MarkdownEditorProps, 'onText'> & { width: number }) {
  const [text, setText] = useState(props.text);
  const { width, ...rest } = props;
  return (
    <div style={{ width }}>
      <MarkdownEditorView {...rest} text={text} onText={setText} />
    </div>
  );
}

/** What Read draws in place of the text. */
const READ = (
  <Body size="medium" component="p">
    What a reader sees of the file.
  </Body>
);

/**
 * The editor's body on CodeMirror 6, drawn directly: its head with Write and Read, the text, and its foot with the check's word, the
 * line the cursor is on and the line count. The wrapper that loads it only when it first draws is `MarkdownEditor`.
 */
const meta: Meta<typeof Held> = {
  title: 'Look/MarkdownEditorView',
  component: Held,
  args: {
    name: 'step.md',
    glyph: <Glyph name="doc" size={16} />,
    text: SOURCE,
    width: 900,
    status: { word: 'Valid', ink: 'rest' },
    read: READ,
  },
};
export default meta;
type Story = StoryObj<typeof meta>;

/** Waits for the editor's text. */
const loaded = async (root: HTMLElement) => {
  await waitFor(() => expect(root.querySelector('.cm-content')).not.toBeNull(), { timeout: 10000 });
};

/** Read draws what the page hands it in place of the text; Write brings the text back. */
export const Read: Story = {
  play: async ({ canvasElement, userEvent }) => {
    await loaded(canvasElement);
    const read = [...canvasElement.querySelectorAll<HTMLElement>('[role=radio], [role=button]')].find((one) => one.textContent === 'Read')!;
    await userEvent.click(read);
    await expect(canvasElement.querySelector('[data-editor-read]')).toHaveTextContent('What a reader sees of the file.');
    await expect(canvasElement.querySelector('[data-editor-text]')).not.toBeVisible();
    await settled(canvasElement);
  },
};

/** At 360 pixels, in Read: the head wraps and nothing runs past the frame. */
export const ReadNarrow: Story = {
  args: { width: 360 },
  play: async ({ canvasElement, userEvent }) => {
    await loaded(canvasElement);
    const read = [...canvasElement.querySelectorAll<HTMLElement>('[role=radio], [role=button]')].find((one) => one.textContent === 'Read')!;
    await userEvent.click(read);
    const frame = canvasElement.querySelector<HTMLElement>('[data-markdown-editor]')!;
    await expect(frame.scrollWidth).toBeLessThanOrEqual(frame.clientWidth);
    await settled(canvasElement);
  },
};

/** With no Read to draw, Read is off and the text stays. */
export const NoRead: Story = {
  args: { read: undefined },
  play: async ({ canvasElement }) => {
    await loaded(canvasElement);
    const read = [...canvasElement.querySelectorAll<HTMLElement>('[role=radio], [role=button]')].find((one) => one.textContent === 'Read')!;
    await expect(read).toBeDisabled();
    await settled(canvasElement);
  },
};
