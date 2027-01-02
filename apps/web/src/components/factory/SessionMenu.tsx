import { Ellipsis } from 'lucide-react';
import { IconButton, Menu } from 'ui/ds';
import { copyAndTell } from '@/lib/written';

/**
 * The ⋯ beside a factory's name: its session command, copied. The menu closes as it copies, so the snackbar says what came of it.
 * @param props.line The command that opens a session in the factory's home.
 */
export function SessionMenu({ line }: { line: string }) {
  return (
    <Menu
      placement="bottom end"
      triggerButton={<IconButton variant="standard" size="small" icon={Ellipsis} aria-label="More about this factory" data-settings-menu />}
      items={[{ id: 'session', label: 'Copy session command', onAction: () => copyAndTell(line) }]}
    />
  );
}
