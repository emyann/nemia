import { useState } from 'react';
import { FileName, Glyph } from '@/components/look';
import { Body, Tree, TreeItem } from '@/components/ui/ds';
import { cn } from '@/components/ui/ds/utils';
import { pathTo, type TreeNode } from './model';

/** A node's name with its glyph, a file's cut in its middle; dimmed where the template brings none of it. */
function Name({ node }: { node: TreeNode }) {
  return (
    <span className={cn('inline-flex min-w-0 items-center gap-2', node.empty && 'text-on-surface-variant')}>
      <Glyph name={node.glyph} size={16} className="text-on-surface-variant" />
      {node.id.startsWith('file:') ? (
        <FileName name={node.name} />
      ) : (
        <span title={node.name} className="truncate">
          {node.name}
        </span>
      )}
    </span>
  );
}

/** One node and the nodes under it. */
function Item({ node }: { node: TreeNode }) {
  return (
    <TreeItem
      id={node.id}
      data-template-node={node.id}
      data-empty={node.empty ? '' : undefined}
      title={<Name node={node} />}
      textValue={node.name}
      trailingElement={
        node.word === null ? undefined : (
          <Body size="small" colorRole="on-surface-variant" component="span" className="truncate">
            {node.word}
          </Body>
        )
      }
    >
      {node.children.map((child) => (
        <Item key={child.id} node={child} />
      ))}
    </TreeItem>
  );
}

/**
 * The tree of what a template brings, on the kit's Tree, dense: the template at its root, its branches under it. Workflows and the
 * picked node's ancestors are open at first; a branch with nothing in it is dimmed, and can still be picked. The motion is the
 * kit's own: as a branch opens or closes its chevron turns, its rows fade, and the rows under it travel to their place.
 * @param props.root The tree, from `treeOf`.
 * @param props.selected The id of the node picked.
 * @param props.onPick What a press on a node does with its id.
 */
export function TemplateTree({ root, selected, onPick }: { root: TreeNode; selected: string; onPick: (id: string) => void }) {
  const above = (pathTo(root, selected) ?? []).slice(0, -1).map((n) => n.id);
  const [open, setOpen] = useState<Set<string | number>>(() => new Set(['template', 'workflows', ...above]));
  const key = above.join('>');
  const [openedFor, setOpenedFor] = useState(key);
  if (openedFor !== key) {
    setOpenedFor(key);
    if (above.length > 0) setOpen((was) => new Set([...was, ...above]));
  }
  return (
    <Tree
      aria-label="What the template brings"
      density="dense"
      selectionMode="single"
      disallowEmptySelection
      escapeKeyBehavior="none"
      selectedKeys={[selected]}
      onSelectionChange={(keys) => {
        const [first] = keys === 'all' ? [] : keys;
        if (typeof first === 'string' && first !== selected) onPick(first);
      }}
      expandedKeys={open}
      onExpandedChange={setOpen}
    >
      <Item node={root} />
    </Tree>
  );
}
