import { useState } from 'react';
import { Plus, ShieldPlus, UserPlus } from 'lucide-react';
import { FloatingAction } from '@/components/look';
import { Button, FabMenu } from '@/components/ui/ds';
import type { HeldBinding, HeldRole } from '@/lib/roles';
import { BindRole } from './BindRole';
import { CreateRole } from './CreateRole';

/**
 * A factory's Roles page's floating action: a FAB menu of Bind a role and Create a role, each opening its dialog. Where the viewer may do
 * one of them alone it is a FAB with that one's words, and where neither, nothing.
 */
export function AddAccess({
  factory,
  roles,
  bindings,
  taken,
  mayCreate,
}: {
  factory: string;
  /** The roles the viewer may bind, none where they may bind none. */
  roles: readonly HeldRole[];
  /** The factory's bindings, which say who holds a role already. */
  bindings: readonly HeldBinding[];
  /** The names the factory's roles have. */
  taken: readonly string[];
  mayCreate: boolean;
}) {
  const [open, setOpen] = useState<'bind' | 'create' | null>(null);
  const items = [
    ...(roles.length > 0 ? [{ id: 'bind', label: 'Bind a role', icon: UserPlus, onAction: () => setOpen('bind') }] : []),
    ...(mayCreate ? [{ id: 'create', label: 'Create a role', icon: ShieldPlus, onAction: () => setOpen('create') }] : []),
  ];
  const [first] = items;
  if (first === undefined) return null;
  const close = () => setOpen(null);
  return (
    <>
      <FloatingAction>
        {items.length === 1 ? (
          <Button variant="fab" icon={Plus} onPress={first.onAction}>
            {first.label}
          </Button>
        ) : (
          <FabMenu aria-label="Add access" icon={Plus} items={items} />
        )}
      </FloatingAction>
      <BindRole factory={factory} roles={roles} bindings={bindings} isOpen={open === 'bind'} onClose={close} />
      <CreateRole factory={factory} taken={taken} isOpen={open === 'create'} onClose={close} />
    </>
  );
}
