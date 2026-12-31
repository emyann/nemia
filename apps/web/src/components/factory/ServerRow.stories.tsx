import type { Meta, StoryObj } from '@storybook/react-vite';
import { expect } from 'storybook/test';
import { ServerRow } from './FactoryServers';

/** A server of a factory's list in a box `width` wide, its two headers a long plain one and one whose key of a Secret has no value yet. */
function Headed({ width }: { width: number }) {
  return (
    <ul style={{ maxWidth: width }}>
      <ServerRow
        server={{
          name: 'docs',
          type: 'http',
          state: 'pending',
          url: 'https://docs.example/mcp',
          headers: {
            'X-Toolsets': 'actions,code_security,dependabot,discussions,issues,notifications,pull_requests,repos,secret_protection',
            Authorization: { valueFrom: { secretKeyRef: { name: 'docs', key: 'token' } } },
          },
        }}
        pending={false}
        onRemove={() => {}}
        awaits={[{ name: 'docs', key: 'token' }]}
      />
    </ul>
  );
}

/** One server of a factory's list, and the headers it is reached with. */
const meta: Meta<typeof Headed> = { title: 'Factory/ServerRow', component: Headed, args: { width: 720 } };
export default meta;

type Story = StoryObj<typeof meta>;

/** Each header on a line of its own: a plain one's value, and the key another is read from. */
export const Headers: Story = { args: {} };

/** The same in a narrow column (360 px): the long value wraps, and nothing scrolls sideways. */
export const HeadersNarrow: Story = {
  args: { width: 328 },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.scrollWidth).toBeLessThanOrEqual(canvasElement.clientWidth);
  },
};
