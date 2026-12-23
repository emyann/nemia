import type { Meta, StoryObj } from '@storybook/react-vite';
import { HarnessImport } from './HarnessImport';
import { saysReading, Unread } from '../../../.storybook/unread';

/** The agents a harness keeps on the api's machine, each to import into the library. */
const meta: Meta<typeof HarnessImport> = { title: 'Store/HarnessImport', component: HarnessImport, args: { items: [] } };
export default meta;

/** What the harness keeps still read: the shape of its rows, and not that there are none. */
export const BeingRead: StoryObj<typeof meta> = {
  render: (args) => (
    <Unread>
      <div style={{ width: 480 }}>
        <HarnessImport {...args} />
      </div>
    </Unread>
  ),
  play: saysReading('Reading agents…'),
};
